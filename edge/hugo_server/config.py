from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


@dataclass
class EdgeSettings:
    """Factory-clean configuration for Hugo Server on Hugo Box (100% stdlib, zero Rust deps).

    Contains ZERO legacy home IPs, MACs, coordinates, tokens, or credentials.
    """

    app_env: str = "development"
    edge_host: str = "127.0.0.1"
    edge_port: int = 8090
    edge_db_path: Path = Path("./data/hugo_edge.db")
    # Default Shadow Mode = True while legacy Hugo Server is still operating
    shadow_mode: bool = True
    box_serial: str = ""
    box_cloud_token: str = ""
    cloud_api_base_url: str = "http://127.0.0.1:8787"
    go2rtc_api_url: str = "http://127.0.0.1:1984"

    @classmethod
    def from_env(cls) -> "EdgeSettings":
        return cls(
            app_env=os.getenv("APP_ENV", "development"),
            edge_host=os.getenv("EDGE_HOST", "127.0.0.1"),
            edge_port=int(os.getenv("EDGE_PORT", "8090")),
            edge_db_path=Path(os.getenv("EDGE_DB_PATH", "./data/hugo_edge.db")),
            shadow_mode=_env_bool("SHADOW_MODE", True),
            box_serial=os.getenv("BOX_SERIAL", ""),
            box_cloud_token=os.getenv("BOX_CLOUD_TOKEN", ""),
            cloud_api_base_url=os.getenv("CLOUD_API_BASE_URL", "http://127.0.0.1:8787"),
            go2rtc_api_url=os.getenv("GO2RTC_API_URL", "http://127.0.0.1:1984"),
        )
