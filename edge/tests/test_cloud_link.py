from __future__ import annotations

import json
from pathlib import Path
import httpx

from hugo_server.cloud_link import OutboundCloudLink
from hugo_server.db import EdgeDatabase
from hugo_server.watchdog import BoundedWatchdog


def test_outbound_heartbeat_sends_authenticated_telemetry(tmp_path: Path) -> None:
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["serial"] = request.headers.get("X-Box-Serial")
        captured["auth"] = request.headers.get("Authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(200, json={"status": "ok", "box_id": "box-1"})

    db = EdgeDatabase(tmp_path / "edge.db")
    link = OutboundCloudLink(
        db=db,
        cloud_base_url="https://api.example.test",
        box_serial="hugo-box-0001",
        box_token="secret-box-token",
        shadow_mode=True,
        data_dir=tmp_path,
        transport=httpx.MockTransport(handler),
    )

    ok, res = link.send_heartbeat(running_modules=["network"], active_errors=[])
    assert ok is True
    assert res["box_id"] == "box-1"
    assert captured["serial"] == "HUGO-BOX-0001"
    assert captured["auth"] == "Bearer secret-box-token"
    assert captured["body"]["shadow_mode"] is True
    assert captured["body"]["telemetry"]["managed_devices"] == 0


def test_offline_event_queue_persists_and_drains(tmp_path: Path) -> None:
    db = EdgeDatabase(tmp_path / "queue.db")
    link = OutboundCloudLink(
        db=db,
        cloud_base_url="https://api.example.test",
        box_serial="HUGO-BOX-0002",
        box_token="tok",
        data_dir=tmp_path,
    )
    link.enqueue_offline_event("camera.motion", {"cam": "front"})
    link.enqueue_offline_event("net.outage", {"scope": "wan"})

    # Simulate partial failure: first succeeds, second fails
    calls: list[str] = []

    def flaky_sender(ev_type: str, _payload: dict) -> bool:
        calls.append(ev_type)
        return ev_type == "camera.motion"

    stats1 = link.drain_offline_queue(flaky_sender)
    assert stats1 == {"sent": 1, "failed": 1}

    # Second pass succeeds for remaining item
    stats2 = link.drain_offline_queue(lambda _t, _p: True)
    assert stats2 == {"sent": 1, "failed": 0}


def test_bounded_watchdog_stops_infinite_restart_loop() -> None:
    wd = BoundedWatchdog(max_restarts=3, window_sec=60.0)
    assert wd.record_and_allow_restart("go2rtc", now=10.0) is True
    assert wd.record_and_allow_restart("go2rtc", now=20.0) is True
    assert wd.record_and_allow_restart("go2rtc", now=30.0) is True
    assert wd.record_and_allow_restart("go2rtc", now=40.0) is False
    # After sliding window expires, restart is allowed again
    assert wd.record_and_allow_restart("go2rtc", now=75.0) is True
