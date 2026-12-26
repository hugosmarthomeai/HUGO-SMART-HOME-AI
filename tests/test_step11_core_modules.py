from __future__ import annotations

from hugo_drivers.base import is_randomized_mac, normalize_mac
from hugo_drivers.gate_tmt_protocol import (
    CommandDeliveryStage,
    DecodedGateTelemetry,
    GatePhysicalState,
    derive_standardized_state,
)
from hugo_modules.camera_center import (
    CameraDefinition,
    SecurityEventDebouncer,
    build_go2rtc_streams_config,
    select_stream_key,
)
from hugo_modules.digital_twin import DigitalTwinEngine, NetworkNodeSnapshot
from hugo_modules.smart_gate import PresenceVerificationSignals, SafeSmartGateService


def test_mac_normalization_and_randomization_detection() -> None:
    assert normalize_mac("AA-BB-CC-11-22-33") == "aa:bb:cc:11:22:33"
    assert is_randomized_mac("02:11:22:33:44:55") is True
    assert is_randomized_mac("00:11:22:33:44:55") is False


def test_digital_twin_anti_flapping_and_root_cause_suppression() -> None:
    twin = DigitalTwinEngine(offline_grace_sec=45.0)
    gw = NetworkNodeSnapshot("gw-1", "Router", "gateway", online=True)
    ap = NetworkNodeSnapshot("ap-1", "AP Sân", "ap", online=True, parent_id="gw-1")
    cam = NetworkNodeSnapshot("cam-1", "Cam Cổng", "camera", online=True, parent_id="ap-1", ap_id="ap-1")

    # Seed emits zero boot-storm events
    assert twin.evaluate_snapshot([gw, ap, cam], now=100.0) == []

    # Brief drop (<45s) does NOT trigger offline
    ap_down = NetworkNodeSnapshot("ap-1", "AP Sân", "ap", online=False, parent_id="gw-1")
    cam_down = NetworkNodeSnapshot("cam-1", "Cam Cổng", "camera", online=False, parent_id="ap-1")
    assert twin.evaluate_snapshot([gw, ap_down, cam_down], now=120.0) == []

    # After 45s grace, both confirm offline and diagnosis suppresses child cam under parent ap
    events = twin.evaluate_snapshot([gw, ap_down, cam_down], now=170.0)
    assert len(events) == 2
    diag = twin.diagnose_root_cause()
    assert diag["status"] == "degraded"
    assert [r["node_id"] for r in diag["root_causes"]] == ["ap-1"]
    assert [c["node_id"] for c in diag["suppressed_children"]] == ["cam-1"]


def test_smart_gate_safety_invariants_and_shadow_mode() -> None:
    gate = SafeSmartGateService(shadow_mode=True, read_only_lock=True)
    gate.online = True
    gate.physical_state = GatePhysicalState.CLOSED

    # Single-factor MAC/AP or geolocation alone MUST be rejected
    ok_weak, reason_weak = gate.evaluate_auto_open_signals(
        PresenceVerificationSignals(
            ap_station_verified=True,
            device_auth_token_verified=False,
            no_mac_ip_conflict=True,
            geolocation_hint=True,
        ),
        now=100.0,
    )
    assert ok_weak is False
    assert reason_weak == "insufficient_device_auth_proof"

    # Multi-factor verified passes signal check
    ok_strong, _ = gate.evaluate_auto_open_signals(
        PresenceVerificationSignals(
            ap_station_verified=True,
            device_auth_token_verified=True,
            no_mac_ip_conflict=True,
        ),
        now=100.0,
    )
    assert ok_strong is True

    # AI camera source is strictly blocked
    ai_res = gate.execute_command(request_id="req-ai", action="open", actor="ai", source="ai_camera", confirmed=True, now=101.0)
    assert ai_res.accepted is False
    assert ai_res.reason == "ai_camera_blocked"

    # Shadow mode simulates without physical actuation
    sh_res = gate.execute_command(request_id="req-1", action="open", actor="owner", source="app", confirmed=True, now=102.0)
    assert sh_res.accepted is True
    assert sh_res.stage == CommandDeliveryStage.SHADOW_SIMULATED

    # Replay request_id is rejected
    rep_res = gate.execute_command(request_id="req-1", action="open", actor="owner", source="app", confirmed=True, now=103.0)
    assert rep_res.accepted is False
    assert rep_res.reason == "replay_detected"

    # Protocol state derivation: stale telemetry -> UNKNOWN, endpoint <=5 -> CLOSED
    assert derive_standardized_state(DecodedGateTelemetry(3, False, 90), online=True, stale=False) == GatePhysicalState.CLOSED
    assert derive_standardized_state(DecodedGateTelemetry(3, False, 90), online=True, stale=True) == GatePhysicalState.UNKNOWN


def test_camera_go2rtc_streams_and_event_debouncer() -> None:
    cams = [
        CameraDefinition("cam1", "Cổng", "rtsp://host/sub", "rtsp://host/main"),
    ]
    cfg = build_go2rtc_streams_config(cams)
    assert cfg["streams"]["cam1_sub"] == "rtsp://host/sub"
    assert select_stream_key("cam1", grid_count=9, fullscreen=False) == "cam1_sub"
    assert select_stream_key("cam1", grid_count=9, fullscreen=True) == "cam1_main"

    debouncer = SecurityEventDebouncer(cooldown_sec=45.0)
    assert debouncer.should_emit("cam1", "human", now=10.0) is True
    assert debouncer.should_emit("cam1", "human", now=30.0) is False
    assert debouncer.should_emit("cam1", "human", now=60.0) is True
