from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class EdgeSettings(BaseSettings):
    """Factory-clean configuration for Hugo Server on Hugo Box.

    Contains ZERO legacy home IPs, MACs, coordinates, tokens, or credentials.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    edge_host: str = "127.0.0.1"
    edge_port: int = 8090
    edge_db_path: Path = Path("./data/hugo_edge.db")
    # Default Shadow Mode = True while legacy Hugo Server is still operating
    shadow_mode: bool = True
    box_serial: str = ""
    cloud_api_base_url: str = "http://127.0.0.1:8787"
    go2rtc_api_url: str = "http://127.0.0.1:1984"
