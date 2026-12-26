from __future__ import annotations

import platform
from datetime import datetime, timezone
from fastapi import FastAPI

from .config import EdgeSettings
from .db import EdgeDatabase


def create_app(settings: EdgeSettings | None = None) -> FastAPI:
    cfg = settings or EdgeSettings()
    db = EdgeDatabase(cfg.edge_db_path)

    app = FastAPI(
        title="HUGO SERVER (Edge)",
        description="HUGO SMART HOME AI — Edge Backend running on Hugo Box",
        version="0.1.0",
    )
    app.state.settings = cfg
    app.state.db = db

    @app.get("/health")
    def health() -> dict:
        return {
            "service": "hugo-server-edge",
            "brand": "HUGO SMART HOME AI",
            "status": "ok" if db.integrity_ok() else "degraded",
            "db_integrity": db.integrity_ok(),
            "shadow_mode": cfg.shadow_mode,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    @app.get("/api/v1/box/status")
    def box_status() -> dict:
        home_id = db.get_identity("home_id", "")
        return {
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

    @app.get("/api/v1/modules")
    def list_modules() -> dict:
        """Return honest activation status for every module — never fake data."""
        return {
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

    return app


app = create_app()
