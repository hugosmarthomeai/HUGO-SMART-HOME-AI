from __future__ import annotations

import base64
import json
import os
import subprocess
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
    sub = f"rtsp://{auth}{ip}:554/onvif1"
    return sub, sub


def _compress_jpeg_thumbnail(raw_jpeg: bytes, max_width: int = 384) -> bytes:
    """Downscale JPEG via ffmpeg to keep Cloud multi-cam overview thumbnails lean (~10-20 KB)."""
    if len(raw_jpeg) <= 28_000:
        return raw_jpeg
    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-f",
                "image2pipe",
                "-vcodec",
                "mjpeg",
                "-i",
                "pipe:0",
                "-vf",
                f"scale='min({max_width},iw)':-2",
                "-q:v",
                "8",
                "-f",
                "image2pipe",
                "-vcodec",
                "mjpeg",
                "pipe:1",
            ],
            input=raw_jpeg,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=4.0,
        )
        if proc.returncode == 0 and len(proc.stdout) > 400 and proc.stdout[:2] == b"\xff\xd8":
            return proc.stdout
    except Exception:  # noqa: BLE001
        pass
    return raw_jpeg


class LocalCameraManager:
    """Manages local go2rtc streams and chmod 600 camera config on Hugo Box.

    Never exposes passwords or RTSP URLs in telemetry or logs.
    """

    def __init__(self, config_path: Path, go2rtc_api_url: str = "http://127.0.0.1:1984") -> None:
        self.config_path = config_path
        self.go2rtc_api_url = go2rtc_api_url.rstrip("/")
        self._cameras: dict[str, dict[str, Any]] = {}
        self._snapshots: dict[str, str] = {}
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

    def _probe_snapshot(self, client: httpx.Client, camera_id: str) -> tuple[bool, str, str]:
        try:
            snap = client.get(
                f"{self.go2rtc_api_url}/api/frame.jpeg",
                params={"src": f"{camera_id}_sub"},
                timeout=8.0,
            )
            if snap.status_code == 200 and len(snap.content) > 512 and snap.content[:2] == b"\xff\xd8":
                thumb = _compress_jpeg_thumbnail(snap.content, max_width=384)
                if len(thumb) <= 60_000:
                    b64 = "data:image/jpeg;base64," + base64.b64encode(thumb).decode("ascii")
                    return True, b64, ""
                return True, "", ""
            detail = snap.text[:120] if snap.status_code != 200 else f"Empty JPEG ({len(snap.content)}B)"
            return False, "", f"HTTP {snap.status_code}: {detail}"
        except Exception as exc:  # noqa: BLE001
            return False, "", str(exc)[:120]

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
            with httpx.Client(timeout=8.0) as client:
                r1 = client.put(
                    f"{self.go2rtc_api_url}/api/streams",
                    params={"name": f"{camera_id}_sub", "src": sub_url},
                )
                r2 = client.put(
                    f"{self.go2rtc_api_url}/api/streams",
                    params={"name": f"{camera_id}_main", "src": main_url},
                )
                registered = (200 <= r1.status_code < 300) and (200 <= r2.status_code < 300)
                if not registered:
                    error_msg = f"go2rtc register HTTP {r1.status_code}/{r2.status_code}"
                else:
                    verified, b64, error_msg = self._probe_snapshot(client, camera_id)
                    if b64:
                        self._snapshots[camera_id] = b64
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

    def bind_nvr_batch(
        self,
        *,
        ip: str,
        vendor: str,
        username: str,
        password: str,
        start_channel: int = 1,
        end_channel: int = 8,
        name_prefix: str = "NVR Kênh",
    ) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        s = max(1, min(16, int(start_channel)))
        e = max(s, min(16, int(end_channel)))
        for ch in range(s, e + 1):
            cid = f"cam_{ip.replace('.', '_')}_{ch}"
            res = self.bind_camera(
                camera_id=cid,
                name=f"{name_prefix} {ch}",
                ip=ip,
                vendor=vendor,
                username=username,
                password=password,
                channel=ch,
            )
            results.append(res)
        return results

    def remove_camera(self, camera_id: str) -> bool:
        existed = camera_id in self._cameras
        self._cameras.pop(camera_id, None)
        self._snapshots.pop(camera_id, None)
        self._save()
        try:
            with httpx.Client(timeout=3.0) as client:
                client.delete(f"{self.go2rtc_api_url}/api/streams", params={"src": f"{camera_id}_sub"})
                client.delete(f"{self.go2rtc_api_url}/api/streams", params={"src": f"{camera_id}_main"})
        except Exception:  # noqa: BLE001
            pass
        return existed

    def sync_all_to_go2rtc(self) -> None:
        if not self._cameras:
            return
        try:
            with httpx.Client(timeout=8.0) as client:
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

    def refresh_snapshots(self, max_cameras: int = 9) -> None:
        if not self._cameras:
            return
        changed = False
        try:
            with httpx.Client(timeout=8.0) as client:
                for cid in list(self._cameras.keys())[:max_cameras]:
                    entry = self._cameras[cid]
                    ok, b64, err = self._probe_snapshot(client, cid)
                    new_status = "online" if ok else "registered_unverified"
                    if entry.get("status") != new_status or entry.get("error") != err:
                        entry["status"] = new_status
                        entry["error"] = err
                        changed = True
                    if b64:
                        self._snapshots[cid] = b64
            if changed:
                self._save()
        except Exception:  # noqa: BLE001
            pass

    def _public_view(self, entry: dict[str, Any]) -> dict[str, Any]:
        """Strictly strips RTSP URLs / credentials before sending metadata to Cloud."""
        cid = entry["id"]
        return {
            "id": cid,
            "name": entry["name"],
            "ip": entry["ip"],
            "vendor": entry["vendor"],
            "channel": entry.get("channel", 1),
            "status": entry.get("status", "unknown"),
            "error": entry.get("error", ""),
            "snapshot": self._snapshots.get(cid, ""),
        }

    def list_public_cameras(self) -> list[dict[str, Any]]:
        return [self._public_view(e) for e in self._cameras.values()]
