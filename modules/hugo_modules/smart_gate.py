from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Callable

from hugo_drivers.gate_tmt_protocol import (
    ACTION_WIRE_COMMANDS,
    CommandDeliveryStage,
    GatePhysicalState,
)


@dataclass(frozen=True)
class PresenceVerificationSignals:
    """Multi-factor signals required before automatic gate opening (Section XIV.3).

    NEVER trusts MAC, IP, or RSSI alone.
    """

    ap_station_verified: bool
    device_auth_token_verified: bool  # e.g., Shortcuts HMAC / Passkey / TLS client proof
    no_mac_ip_conflict: bool
    geolocation_hint: bool = False  # Trigger hint ONLY — never grants gate open by itself
    rssi_dbm: int | None = None


@dataclass
class GateCommandResult:
    accepted: bool
    stage: CommandDeliveryStage
    reason: str
    wire_command: str | None = None
    physical_state: GatePhysicalState = GatePhysicalState.UNKNOWN


class SafeSmartGateService:
    """Safety-critical Smart Gate controller with Shadow Mode, replay guard, and anti-spoof checks."""

    def __init__(
        self,
        *,
        shadow_mode: bool = True,
        read_only_lock: bool = True,
        cooldown_sec: float = 90.0,
        manual_close_grace_sec: float = 45.0,
        dispatch_fn: Callable[[str], CommandDeliveryStage] | None = None,
    ) -> None:
        self.shadow_mode = shadow_mode
        self.read_only_lock = read_only_lock
        self.cooldown_sec = cooldown_sec
        self.manual_close_grace_sec = manual_close_grace_sec
        self._dispatch_fn = dispatch_fn
        self.physical_state: GatePhysicalState = GatePhysicalState.UNKNOWN
        self.online: bool = False
        self._seen_request_ids: set[str] = set()
        self._last_open_ts: float = 0.0
        self._last_manual_close_ts: float = 0.0
        self.audit_entries: list[dict] = []

    def evaluate_auto_open_signals(
        self,
        signals: PresenceVerificationSignals,
        *,
        now: float | None = None,
    ) -> tuple[bool, str]:
        ts = time.monotonic() if now is None else now
        if not self.online:
            return False, "gate_offline"
        if self.physical_state != GatePhysicalState.CLOSED:
            return False, f"gate_not_closed:{self.physical_state.value}"
        if (ts - self._last_manual_close_ts) < self.manual_close_grace_sec and self._last_manual_close_ts > 0:
            return False, "manual_close_grace_active"
        if (ts - self._last_open_ts) < self.cooldown_sec and self._last_open_ts > 0:
            return False, "cooldown_active"
        # Strict anti-spoof: MAC/IP/RSSI or geolocation alone is NEVER sufficient
        if not signals.device_auth_token_verified:
            return False, "insufficient_device_auth_proof"
        if not signals.ap_station_verified or not signals.no_mac_ip_conflict:
            return False, "network_identity_unverified"
        return True, "verified_multi_factor"

    def execute_command(
        self,
        *,
        request_id: str,
        action: str,
        actor: str,
        source: str,
        confirmed: bool = False,
        now: float | None = None,
    ) -> GateCommandResult:
        ts = time.monotonic() if now is None else now
        if action not in ACTION_WIRE_COMMANDS:
            return GateCommandResult(False, CommandDeliveryStage.DEVICE_NAK, "invalid_action", physical_state=self.physical_state)
        if source == "ai_camera":
            return GateCommandResult(False, CommandDeliveryStage.DEVICE_NAK, "ai_camera_blocked", physical_state=self.physical_state)
        if not confirmed:
            return GateCommandResult(False, CommandDeliveryStage.DEVICE_NAK, "confirmation_required", physical_state=self.physical_state)
        if request_id in self._seen_request_ids:
            return GateCommandResult(False, CommandDeliveryStage.DEVICE_NAK, "replay_detected", physical_state=self.physical_state)
        if not self.online:
            return GateCommandResult(False, CommandDeliveryStage.TRANSPORT_OFFLINE, "offline_no_queue", physical_state=self.physical_state)

        self._seen_request_ids.add(request_id)
        wire_cmd = ACTION_WIRE_COMMANDS[action]

        if self.shadow_mode:
            self.audit_entries.append(
                {"ts": ts, "request_id": request_id, "actor": actor, "action": action, "stage": CommandDeliveryStage.SHADOW_SIMULATED.value}
            )
            return GateCommandResult(
                True,
                CommandDeliveryStage.SHADOW_SIMULATED,
                "shadow_mode_only_no_physical_actuation",
                wire_command=wire_cmd,
                physical_state=self.physical_state,
            )

        if self.read_only_lock:
            return GateCommandResult(False, CommandDeliveryStage.DEVICE_NAK, "read_only_locked", wire_command=wire_cmd, physical_state=self.physical_state)

        # Single-shot dispatch: NO auto-retry on lost ACK; ACK != confirmed open
        stage = self._dispatch_fn(wire_cmd) if self._dispatch_fn else CommandDeliveryStage.COMMAND_SENT
        if action == "open" and stage == CommandDeliveryStage.DEVICE_ACK:
            self._last_open_ts = ts
        elif action == "close" and stage == CommandDeliveryStage.DEVICE_ACK:
            self._last_manual_close_ts = ts

        self.audit_entries.append(
            {"ts": ts, "request_id": request_id, "actor": actor, "action": action, "stage": stage.value}
        )
        return GateCommandResult(
            stage in (CommandDeliveryStage.COMMAND_SENT, CommandDeliveryStage.DEVICE_ACK),
            stage,
            "dispatched_single_shot",
            wire_command=wire_cmd,
            physical_state=self.physical_state,
        )
