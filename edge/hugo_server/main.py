from __future__ import annotations

import asyncio
import contextlib
import platform
from datetime import datetime, timezone
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from .cloud_link import OutboundCloudLink
from .config import EdgeSettings
from .db import EdgeDatabase
from .lan_discovery import discover_lan_full


def create_app(settings: EdgeSettings | None = None) -> Starlette:
    cfg = settings or EdgeSettings.from_env()
    db = EdgeDatabase(cfg.edge_db_path)
    last_scan: dict = {"subnet_cidr": "unknown", "scanned_at": None, "devices": []}

    async def _cloud_heartbeat_loop() -> None:
        link = OutboundCloudLink(
            db=db,
            cloud_base_url=cfg.cloud_api_base_url,
            box_serial=cfg.box_serial,
            box_token=cfg.box_cloud_token,
            shadow_mode=cfg.shadow_mode,
            data_dir=cfg.edge_db_path.parent,
        )
        cycle = 0
        force_scan = True
        while True:
            if cfg.box_serial and cfg.box_cloud_token:
                if force_scan or cycle % 6 == 0:
                    scan = await asyncio.to_thread(discover_lan_full)
                    last_scan.clear()
                    last_scan.update(scan)
                    force_scan = False
                devices = last_scan.get("devices", [])
                ok, res = await asyncio.to_thread(
                    link.send_heartbeat,
                    running_modules=["edge_core", "network_discovery"],
                    active_errors=[],
                    extra_telemetry={
                        "subnet_cidr": last_scan.get("subnet_cidr"),
                        "scanned_at": last_scan.get("scanned_at"),
                        "discovered_devices": devices,
                        "managed_devices": len(devices),
                    },
                )
                if ok and isinstance(res, dict) and res.get("scan_requested"):
                    force_scan = True
                cycle += 1
            await asyncio.sleep(10)

    @contextlib.asynccontextmanager
    async def lifespan(_app: Starlette):
        task: asyncio.Task | None = None
        if cfg.box_serial and cfg.box_cloud_token:
            task = asyncio.create_task(_cloud_heartbeat_loop())
        try:
            yield
        finally:
            if task:
                task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await task

    async def health(_request: Request) -> JSONResponse:
        ok = db.integrity_ok()
        return JSONResponse(
            {
                "service": "hugo-server-edge",
                "brand": "HUGO SMART HOME AI",
                "status": "ok" if ok else "degraded",
                "db_integrity": ok,
                "shadow_mode": cfg.shadow_mode,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )

    async def box_status(_request: Request) -> JSONResponse:
        home_id = db.get_identity("home_id", "")
        devices = last_scan.get("devices", [])
        return JSONResponse(
            {
                "serial": cfg.box_serial or db.get_identity("serial", "UNPROVISIONED"),
                "provisioned": bool(home_id or cfg.box_serial),
                "home_id": home_id or None,
                "shadow_mode": cfg.shadow_mode,
                "managed_devices": len(devices) or db.count_devices(),
                "subnet_cidr": last_scan.get("subnet_cidr"),
                "platform": {
                    "system": platform.system(),
                    "machine": platform.machine(),
                    "python": platform.python_version(),
                },
            }
        )

    async def list_modules(_request: Request) -> JSONResponse:
        """Return honest activation status for every module — never fake data."""
        devices = last_scan.get("devices", [])
        net_state = "active" if len(devices) > 0 else "inactive"
        return JSONResponse(
            {
                "modules": [
                    {"key": "network", "state": net_state, "reason": f"Đã phát hiện {len(devices)} thiết bị LAN" if devices else "Chưa khảo sát mạng"},
                    {"key": "camera_security", "state": "inactive", "reason": "Chưa cấu hình camera"},
                    {"key": "smart_gate", "state": "inactive", "reason": "Chưa cấu hình cổng (Shadow Mode mặc định)"},
                    {"key": "hugo_ai", "state": "standby", "reason": "Sẵn sàng kết nối AI Provider Gateway"},
                    {"key": "smart_ac", "state": "not_installed", "reason": "Module mở rộng chưa kích hoạt"},
                    {"key": "tv_manager", "state": "not_installed", "reason": "Module mở rộng chưa kích hoạt"},
                    {"key": "smart_energy", "state": "not_installed", "reason": "Module mở rộng chưa kích hoạt"},
                    {"key": "smart_light", "state": "not_installed", "reason": "Module mở rộng chưa kích hoạt"},
                    {"key": "smart_garden", "state": "not_installed", "reason": "Module mở rộng chưa kích hoạt"},
                ]
            }
        )

    async def lan_devices(_request: Request) -> JSONResponse:
        scan = await asyncio.to_thread(discover_lan_full)
        last_scan.clear()
        last_scan.update(scan)
        return JSONResponse({"count": len(scan["devices"]), **scan})

    app = Starlette(
        lifespan=lifespan,
        routes=[
            Route("/health", health, methods=["GET"]),
            Route("/api/v1/box/status", box_status, methods=["GET"]),
            Route("/api/v1/modules", list_modules, methods=["GET"]),
            Route("/api/v1/lan/devices", lan_devices, methods=["GET"]),
        ],
    )
    app.state.settings = cfg
    app.state.db = db
    return app


app = create_app()
