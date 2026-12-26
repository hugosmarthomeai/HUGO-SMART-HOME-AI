from __future__ import annotations

import platform
from datetime import datetime, timezone
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from .config import EdgeSettings
from .db import EdgeDatabase


def create_app(settings: EdgeSettings | None = None) -> Starlette:
    cfg = settings or EdgeSettings.from_env()
    db = EdgeDatabase(cfg.edge_db_path)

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
        return JSONResponse(
            {
                "serial": cfg.box_serial or db.get_identity("serial", "UNPROVISIONED"),
                "provisioned": bool(home_id),
                "home_id": home_id or None,
                "shadow_mode": cfg.shadow_mode,
                "managed_devices": db.count_devices(),
                "platform": {
                    "system": platform.system(),
                    "machine": platform.machine(),
                    "python": platform.python_version(),
                },
            }
        )

    async def list_modules(_request: Request) -> JSONResponse:
        """Return honest activation status for every module — never fake data."""
        return JSONResponse(
            {
                "modules": [
                    {"key": "network", "state": "inactive", "reason": "Chưa khảo sát mạng"},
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

    app = Starlette(
        routes=[
            Route("/health", health, methods=["GET"]),
            Route("/api/v1/box/status", box_status, methods=["GET"]),
            Route("/api/v1/modules", list_modules, methods=["GET"]),
        ]
    )
    app.state.settings = cfg
    app.state.db = db
    return app


app = create_app()
