from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CameraDefinition:
    camera_id: str
    name: str
    substream_rtsp: str
    mainstream_rtsp: str
    vendor: str = "generic_rtsp"


def build_go2rtc_streams_config(cameras: list[CameraDefinition]) -> dict[str, dict[str, str]]:
    """Generate dynamic go2rtc stream map (zero hardcoded home IPs; substream + mainstream)."""
    streams: dict[str, str] = {}
    for cam in cameras:
        streams[f"{cam.camera_id}_sub"] = cam.substream_rtsp
        streams[f"{cam.camera_id}_main"] = cam.mainstream_rtsp
    return {"streams": streams}


def select_stream_key(camera_id: str, *, grid_count: int, fullscreen: bool) -> str:
    """Use substream for multi-camera walls (4/8-9/16) and mainstream for fullscreen."""
    if fullscreen or grid_count <= 1:
        return f"{camera_id}_main"
    return f"{camera_id}_sub"


class SecurityEventDebouncer:
    """Prevents duplicate security alerts per camera+event_type within cooldown window."""

    def __init__(self, cooldown_sec: float = 45.0) -> None:
        self.cooldown_sec = cooldown_sec
        self._last_seen: dict[tuple[str, str], float] = {}

    def should_emit(self, camera_id: str, event_type: str, now: float) -> bool:
        key = (camera_id, event_type)
        prev = self._last_seen.get(key)
        if prev is not None and (now - prev) < self.cooldown_sec:
            return False
        self._last_seen[key] = now
        return True
