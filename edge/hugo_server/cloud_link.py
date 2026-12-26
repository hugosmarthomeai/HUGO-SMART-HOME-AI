from __future__ import annotations

import json
import platform
import shutil
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable
import httpx

from .db import EdgeDatabase


@dataclass
class BoxTelemetry:
    storage_free_gb: float
    storage_total_gb: float
    uptime_sec: int
    managed_devices: int
    running_modules: list[str]
    active_errors: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "storage_free_gb": self.storage_free_gb,
            "storage_total_gb": self.storage_total_gb,
            "uptime_sec": self.uptime_sec,
            "managed_devices": self.managed_devices,
            "running_modules": self.running_modules,
            "active_errors": self.active_errors,
        }


class OutboundCloudLink:
    """Outbound-only Hugo Box -> HUGO CLOUD link (no router port forwarding required).

    Supports authenticated telemetry heartbeats and offline event queue persistence.
    """

    def __init__(
        self,
        *,
        db: EdgeDatabase,
        cloud_base_url: str,
        box_serial: str,
        box_token: str,
        shadow_mode: bool = True,
        software_version: str = "0.1.0",
        data_dir: Path = Path("."),
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.db = db
        self.cloud_base_url = cloud_base_url.rstrip("/")
        self.box_serial = box_serial.strip().upper()
        self.box_token = box_token.strip()
        self.shadow_mode = shadow_mode
        self.software_version = software_version
        self.data_dir = data_dir
        self._started_at = time.monotonic()
        self._transport = transport

    def collect_telemetry(
        self,
        running_modules: list[str] | None = None,
        active_errors: list[str] | None = None,
    ) -> BoxTelemetry:
        usage = shutil.disk_usage(self.data_dir if self.data_dir.exists() else Path("."))
        return BoxTelemetry(
            storage_free_gb=round(usage.free / (1024**3), 2),
            storage_total_gb=round(usage.total / (1024**3), 2),
            uptime_sec=int(time.monotonic() - self._started_at),
            managed_devices=self.db.count_devices(),
            running_modules=running_modules or [],
            active_errors=active_errors or [],
        )

    def send_heartbeat(
        self,
        running_modules: list[str] | None = None,
        active_errors: list[str] | None = None,
        extra_telemetry: dict[str, Any] | None = None,
    ) -> tuple[bool, dict[str, Any]]:
        if not self.box_serial or not self.box_token:
            return False, {"error": "BOX_UNPROVISIONED"}

        telemetry = self.collect_telemetry(running_modules, active_errors).to_dict()
        if extra_telemetry:
            telemetry.update(extra_telemetry)

        payload = {
            "hardware_type": f"{platform.system().lower()}-{platform.machine().lower()}",
            "os_info": f"{platform.system()} {platform.release()}",
            "software_version": self.software_version,
            "shadow_mode": self.shadow_mode,
            "telemetry": telemetry,
        }
        headers = {
            "X-Box-Serial": self.box_serial,
            "Authorization": f"Bearer {self.box_token}",
            "Content-Type": "application/json",
        }
        try:
            with httpx.Client(timeout=10.0, transport=self._transport) as client:
                res = client.post(
                    f"{self.cloud_base_url}/api/v1/box/telemetry",
                    json=payload,
                    headers=headers,
                )
            if res.status_code == 200:
                return True, res.json()
            return False, {"status_code": res.status_code, "body": res.text[:200]}
        except httpx.HTTPError as exc:
            return False, {"error": str(exc)}

    def enqueue_offline_event(self, event_type: str, payload: dict[str, Any]) -> int:
        with self.db.connect() as conn:
            cur = conn.execute(
                "INSERT INTO offline_event_queue (event_type, payload_json) VALUES (?, ?)",
                (event_type, json.dumps(payload, ensure_ascii=False)),
            )
            return int(cur.lastrowid or 0)

    def drain_offline_queue(
        self,
        sender: Callable[[str, dict[str, Any]], bool],
        limit: int = 50,
    ) -> dict[str, int]:
        sent = 0
        failed = 0
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT id, event_type, payload_json FROM offline_event_queue ORDER BY id ASC LIMIT ?",
                (limit,),
            ).fetchall()
            for row in rows:
                ok = sender(str(row["event_type"]), json.loads(row["payload_json"]))
                if ok:
                    conn.execute("DELETE FROM offline_event_queue WHERE id = ?", (row["id"],))
                    sent += 1
                else:
                    conn.execute(
                        "UPDATE offline_event_queue SET attempts = attempts + 1 WHERE id = ?",
                        (row["id"],),
                    )
                    failed += 1
        return {"sent": sent, "failed": failed}
