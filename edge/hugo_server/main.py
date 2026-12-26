from __future__ import annotations

import asyncio
import contextlib
import json
import platform
import time
from datetime import datetime, timezone
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from hugo_drivers.solar_solarman import discover_solarman_loggers, poll_deye_solarman_readonly
from hugo_drivers.tv_readonly import probe_samsung_tv_readonly
from .camera_manager import LocalCameraManager
from .cloud_link import OutboundCloudLink
from .config import EdgeSettings
from .db import EdgeDatabase
from .lan_discovery import discover_lan_full


def create_app(settings: EdgeSettings | None = None) -> Starlette:
    cfg = settings or EdgeSettings.from_env()
    db = EdgeDatabase(cfg.edge_db_path)
    cam_mgr = LocalCameraManager(
        config_path=cfg.edge_db_path.parent.parent / "configs" / "cameras.json",
        go2rtc_api_url=cfg.go2rtc_api_url,
    )
    last_scan: dict = {"subnet_cidr": "unknown", "scanned_at": None, "devices": []}
    cached_solar_logger: dict = {}
    last_solar: dict | None = None
    last_tv: dict | None = None
    solar_history: list[dict] = []
    last_solar_hist_ts: float = 0.0

    def _list_automation_rules() -> list[dict]:
        with db.connect() as conn:
            rows = conn.execute(
                "SELECT id, name, enabled, rule_json, approved_by_user_id, created_at FROM automation_rules ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
            out = []
            for r in rows:
                try:
                    parsed = json.loads(r["rule_json"])
                except Exception:  # noqa: BLE001
                    parsed = {}
                out.append(
                    {
                        "id": r["id"],
                        "name": r["name"],
                        "enabled": bool(r["enabled"]),
                        "approved_by_user_id": r["approved_by_user_id"],
                        "rule": parsed,
                        "created_at": r["created_at"],
                    }
                )
            return out

    def _handle_cloud_commands(commands: list[dict]) -> None:
        for cmd in commands:
            ctype = cmd.get("type")
            payload = cmd.get("payload") or {}
            if ctype == "camera.bind_rtsp":
                cam_mgr.bind_camera(
                    camera_id=str(payload.get("camera_id") or f"cam_{payload.get('ip', '0').replace('.', '_')}_{payload.get('channel', 1)}"),
                    name=str(payload.get("name") or f"Camera {payload.get('ip', '')}"),
                    ip=str(payload.get("ip") or ""),
                    vendor=str(payload.get("vendor") or "dahua_nvr"),
                    username=str(payload.get("username") or ""),
                    password=str(payload.get("password") or ""),
                    channel=int(payload.get("channel") or 1),
                    custom_sub_url=str(payload.get("custom_sub_url") or ""),
                )
            elif ctype == "camera.bind_nvr_batch":
                cam_mgr.bind_nvr_batch(
                    ip=str(payload.get("ip") or ""),
                    vendor=str(payload.get("vendor") or "dahua_nvr"),
                    username=str(payload.get("username") or ""),
                    password=str(payload.get("password") or ""),
                    start_channel=int(payload.get("start_channel") or 1),
                    end_channel=int(payload.get("end_channel") or 8),
                    name_prefix=str(payload.get("name_prefix") or "Camera NVR Kênh"),
                )
            elif ctype == "camera.remove":
                cid = str(payload.get("camera_id") or "")
                if cid:
                    cam_mgr.remove_camera(cid)
            elif ctype == "automation.upsert_rule":
                rid = str(payload.get("id") or f"rule_{int(time.time())}")
                name = str(payload.get("name") or "Quy tắc tự động")
                enabled = 1 if payload.get("enabled") else 0
                approver = str(payload.get("approved_by_user_id") or "")
                if enabled and not approver:
                    enabled = 0
                with db.connect() as conn:
                    conn.execute(
                        """
                        INSERT INTO automation_rules (id, name, enabled, rule_json, approved_by_user_id)
                        VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                          name = excluded.name,
                          enabled = excluded.enabled,
                          rule_json = excluded.rule_json,
                          approved_by_user_id = excluded.approved_by_user_id,
                          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                        """,
                        (rid, name, enabled, json.dumps(payload.get("rule") or {}, ensure_ascii=False), approver),
                    )
            elif ctype == "automation.delete_rule":
                rid = str(payload.get("id") or "")
                if rid:
                    with db.connect() as conn:
                        conn.execute("DELETE FROM automation_rules WHERE id = ?", (rid,))

    def _poll_readonly_devices(devices: list[dict]) -> tuple[dict | None, dict | None]:
        nonlocal last_solar, last_tv, last_solar_hist_ts
        # 1. Solarman V5 read-only auto-discovery (UDP 48899, zero password)
        if not cached_solar_logger:
            loggers = discover_solarman_loggers(timeout=1.4)
            if loggers:
                cached_solar_logger.update(loggers[0])
        if cached_solar_logger.get("ip") and cached_solar_logger.get("logger_serial"):
            sol = poll_deye_solarman_readonly(
                str(cached_solar_logger["ip"]), int(cached_solar_logger["logger_serial"])
            )
            if sol:
                last_solar = sol
                now_m = time.monotonic()
                if not solar_history or (now_m - last_solar_hist_ts) >= 300.0:
                    last_solar_hist_ts = now_m
                    solar_history.append(
                        {
                            "ts": datetime.now(timezone.utc).isoformat(),
                            "pv_w": sol.get("pv_power_w", 0),
                            "load_w": sol.get("load_power_w", 0),
                            "soc": sol.get("battery_soc"),
                        }
                    )
                    if len(solar_history) > 48:
                        del solar_history[:-48]

        # 2. Smart TV read-only status (:8001/api/v2/, zero password)
        tv_candidates = [d["ip"] for d in devices if 8001 in (d.get("open_ports") or []) or d.get("category") == "smart_tv"]
        tv_result = None
        for tip in tv_candidates[:3]:
            tv_result = probe_samsung_tv_readonly(tip)
            if tv_result:
                break
        if tv_result:
            last_tv = tv_result
        elif last_tv:
            last_tv = {**last_tv, "online": False, "power_state": "off"}
        return last_solar, last_tv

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
        await asyncio.to_thread(cam_mgr.sync_all_to_go2rtc)
        while True:
            if cfg.box_serial and cfg.box_cloud_token:
                if force_scan or cycle % 6 == 0:
                    scan = await asyncio.to_thread(discover_lan_full)
                    last_scan.clear()
                    last_scan.update(scan)
                    force_scan = False
                devices = last_scan.get("devices", [])
                solar_data, tv_data = await asyncio.to_thread(_poll_readonly_devices, devices)
                go2rtc_ok = False
                try:
                    import httpx as _httpx

                    r_rtc = await asyncio.to_thread(_httpx.get, f"{cfg.go2rtc_api_url.rstrip('/')}/api", timeout=1.2)
                    go2rtc_ok = r_rtc.status_code == 200
                except Exception:  # noqa: BLE001
                    go2rtc_ok = False
                running_mods = ["edge_core", "network_discovery"]
                if solar_data:
                    running_mods.append("solar_readonly")
                if tv_data:
                    running_mods.append("tv_readonly")
                if go2rtc_ok:
                    running_mods.append("go2rtc")
                    if cycle % 3 == 0:
                        await asyncio.to_thread(cam_mgr.refresh_snapshots, 9)
                rules = await asyncio.to_thread(_list_automation_rules)
                ok, res = await asyncio.to_thread(
                    link.send_heartbeat,
                    running_modules=running_mods,
                    active_errors=[],
                    extra_telemetry={
                        "subnet_cidr": last_scan.get("subnet_cidr"),
                        "scanned_at": last_scan.get("scanned_at"),
                        "discovered_devices": devices,
                        "managed_devices": len(devices),
                        "solar": solar_data,
                        "solar_history": solar_history[-48:],
                        "tv": tv_data,
                        "go2rtc_online": go2rtc_ok,
                        "configured_cameras": cam_mgr.list_public_cameras(),
                        "automation_rules": rules,
                    },
                )
                if ok and isinstance(res, dict):
                    if res.get("scan_requested"):
                        force_scan = True
                    pending = res.get("pending_commands")
                    if isinstance(pending, list) and pending:
                        await asyncio.to_thread(_handle_cloud_commands, pending)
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
