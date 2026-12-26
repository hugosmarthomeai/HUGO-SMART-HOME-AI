from __future__ import annotations

from typing import Any
import httpx


def probe_samsung_tv_readonly(ip: str, timeout: float = 1.5) -> dict[str, Any] | None:
    """Strictly read-only Samsung Smart TV status check on :8001/api/v2/ (no pairing/password needed)."""
    try:
        with httpx.Client(timeout=timeout) as client:
            res = client.get(f"http://{ip}:8001/api/v2/")
            if res.status_code != 200:
                return None
            data = res.json()
            dev = data.get("device") or {}
            power = str(dev.get("PowerState", "on")).lower()
            return {
                "online": True,
                "ip": ip,
                "name": str(dev.get("name") or data.get("name") or "Smart TV"),
                "model": str(dev.get("modelName") or ""),
                "power_state": "on" if power == "on" else "standby",
            }
    except Exception:  # noqa: BLE001
        return None
