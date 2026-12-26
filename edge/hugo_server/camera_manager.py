from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any
from urllib.parse import quote
import httpx


def build_rtsp_urls(
    *,
    ip: str,
    vendor: str,
    username: str,
    password: str,
    channel: int = 1,
    custom_sub_url: str = "",
) -> tuple[str, str]:
    """Build standard substream & mainstream RTSP URLs with safely encoded credentials."""
    if vendor == "rtsp_custom" and custom_sub_url:
        return custom_sub_url, custom_sub_url

    u = quote(username, safe="")
    p = quote(password, safe="")
    auth = f"{u}:{p}@" if username else ""

    if vendor in ("dahua_nvr", "dahua_ipc", "imou"):
        sub = f"rtsp://{auth}{ip}:554/cam/realmonitor?channel={channel}&subtype=1"
        main = f"rtsp://{auth}{ip}:554/cam/realmonitor?channel={channel}&subtype=0"
        return sub, main
    if vendor == "hikvision":
        sub = f"rtsp://{auth}{ip}:554/Streaming/Channels/{channel}02"
        main = f"rtsp://{auth}{ip}:554/Streaming/Channels/{channel}01"
        return sub, main
    # Generic ONVIF / RTSP
    sub = f"rtsp://{auth}{ip}:554/onvif1"
    return sub, sub


class LocalCameraManager:
    """Manages local go2rtc streams and chmod 600 camera config on Hugo Box.

    Never exposes passwords in telemetry or logs.
    """

    def __init__(self, config_path: Path, go2rtc_api_url: str = "http://127.0.0.1:1984") -> None:
        self.config_path = config_path
        self.go2rtc_api_url = go2rtc_api_url.rstrip("/")
        self._cameras: dict[str, dict[str, Any]] = {}
        self._load()

    def _load(self) -> None:
        if not self.config_path.exists():
            return
        try:
            data = json.loads(self.config_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                self._cameras = data
        except Exception:  # noqa: BLE001
            self._cameras = {}

    def _save(self) -> None:
        self.config_path.parent.mkdir(parents=True, exist_ok=True)
        self.config_path.write_text(json.dumps(self._cameras, ensure_ascii=False, indent=2), encoding="utf-8")
        try:
            os.chmod(self.config_path, 0o600)
        except OSError:
            pass

    def bind_camera(
        self,
        *,
        camera_id: str,
        name: str,
        ip: str,
        vendor: str,
        username: str,
        password: str,
        channel: int = 1,
        custom_sub_url: str = "",
    ) -> dict[str, Any]:
        sub_url, main_url = build_rtsp_urls(
            ip=ip,
            vendor=vendor,
            username=username,
            password=password,
            channel=channel,
            custom_sub_url=custom_sub_url,
        )
        registered = False
        verified = False
        error_msg = ""

        try:
            with httpx.Client(timeout=5.0) as client:
                r1 = client.put(
                    f"{self.go2rtc_api_url}/api/streams",
                    params={"name": f"{camera_id}_sub", "src": sub_url},
                )
                r2 = client.put(
                    f"{self.go2rtc_api_url}/api/streams",
                    params={"name": f"{camera_id}_main", "src": main_url},
                )
                registered = r1.status_code == 200 and r2.status_code == 200
                if registered:
                    snap = client.get(f"{self.go2rtc_api_url}/api/frame.jpeg", params={"src": f"{camera_id}_sub"})
                    if snap.status_code == 200 and len(snap.content) > 512:
                        verified = True
                    else:
                        error_msg = f"Không lấy được khung hình (HTTP {snap.status_code}) — kiểm tra lại tài khoản/kênh"
        except Exception as exc:  # noqa: BLE001
            error_msg = str(exc)[:120]

        entry = {
            "id": camera_id,
            "name": name,
            "ip": ip,
            "vendor": vendor,
            "channel": channel,
            "sub_url": sub_url,
            "main_url": main_url,
            "status": "online" if verified else ("registered_unverified" if registered else "error"),
            "error": error_msg,
        }
        self._cameras[camera_id] = entry
        self._save()
        return self._public_view(entry)

    def sync_all_to_go2rtc(self) -> None:
        if not self._cameras:
            return
        try:
            with httpx.Client(timeout=3.0) as client:
                for cid, entry in self._cameras.items():
                    if entry.get("sub_url"):
                        client.put(
                            f"{self.go2rtc_api_url}/api/streams",
                            params={"name": f"{cid}_sub", "src": entry["sub_url"]},
                        )
                    if entry.get("main_url"):
                        client.put(
                            f"{self.go2rtc_api_url}/api/streams",
                            params={"name": f"{cid}_main", "src": entry["main_url"]},
                        )
        except Exception:  # noqa: BLE001
            pass

    @staticmethod
    def _public_view(entry: dict[str, Any]) -> dict[str, Any]:
        """Strictly strips RTSP URLs / credentials before sending metadata to Cloud."""
        return {
            "id": entry["id"],
            "name": entry["name"],
            "ip": entry["ip"],
            "vendor": entry["vendor"],
            "channel": entry.get("channel", 1),
            "status": entry.get("status", "unknown"),
            "error": entry.get("error", ""),
        }

    def list_public_cameras(self) -> list[dict[str, Any]]:
        return [self._public_view(e) for e in self._cameras.values()]
