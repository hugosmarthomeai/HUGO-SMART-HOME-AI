from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class GatePhysicalState(str, Enum):
    OPEN = "OPEN"
    CLOSED = "CLOSED"
    OPENING = "OPENING"
    CLOSING = "CLOSING"
    STOPPED = "STOPPED"
    PARTIAL = "PARTIAL"
    OFFLINE = "OFFLINE"
    UNKNOWN = "UNKNOWN"


class CommandDeliveryStage(str, Enum):
    """Strictly separates command dispatch, device ACK, movement, and confirmed physical state."""

    SHADOW_SIMULATED = "SHADOW_SIMULATED"
    COMMAND_SENT = "COMMAND_SENT"
    DEVICE_ACK = "DEVICE_ACK"
    DEVICE_NAK = "DEVICE_NAK"
    TIMEOUT_NO_RETRY = "TIMEOUT_NO_RETRY"
    TRANSPORT_OFFLINE = "TRANSPORT_OFFLINE"
    MOVING = "MOVING"
    CONFIRMED_OPEN = "CONFIRMED_OPEN"
    CONFIRMED_CLOSED = "CONFIRMED_CLOSED"


ACTION_WIRE_COMMANDS: dict[str, str] = {
    "open": "FULL OPEN",
    "close": "FULL CLOSE",
    "stop": "STOP",
    "pedestrian": "PED OPEN",
}


@dataclass(frozen=True)
class DecodedGateTelemetry:
    position_percent: int | None
    is_operating: bool | None
    battery_percent: int | None
    direction: str | None = None  # opening | closing | None


def normalize_endpoint_position(position: int | None) -> int | None:
    if position is None:
        return None
    if position <= 5:
        return 0
    if position >= 95:
        return 100
    return max(0, min(100, position))


def derive_standardized_state(
    telemetry: DecodedGateTelemetry | None,
    *,
    online: bool,
    stale: bool,
) -> GatePhysicalState:
    if not online:
        return GatePhysicalState.OFFLINE
    if stale or telemetry is None:
        return GatePhysicalState.UNKNOWN

    pos = normalize_endpoint_position(telemetry.position_percent)
    if telemetry.is_operating:
        if telemetry.direction == "closing":
            return GatePhysicalState.CLOSING
        return GatePhysicalState.OPENING

    if pos is None:
        return GatePhysicalState.UNKNOWN
    if pos == 0:
        return GatePhysicalState.CLOSED
    if pos == 100:
        return GatePhysicalState.OPEN
    return GatePhysicalState.PARTIAL
