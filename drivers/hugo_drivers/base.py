from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class ConfidenceLevel(str, Enum):
    """Distinguishes verified facts from inferred/unknown network observations (Section XII)."""

    VERIFIED = "verified"
    INFERRED = "inferred"
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class DiscoveredDevice:
    device_id: str
    ip: str | None
    mac: str | None
    category: str  # router | ap | switch | camera | nvr | phone | tv | gate | iot | unknown
    vendor: str = "unknown"
    model: str = "unknown"
    parent_ap_mac: str | None = None
    ap_binding_confidence: ConfidenceLevel = ConfidenceLevel.UNKNOWN
    suggested_driver: str | None = None
    evidence: dict[str, Any] = field(default_factory=dict)


def normalize_mac(raw: str | None) -> str | None:
    if not raw:
        return None
    cleaned = raw.strip().lower().replace("-", ":")
    parts = cleaned.split(":")
    if len(parts) != 6 or any(len(p) != 2 for p in parts):
        return None
    try:
        for p in parts:
            int(p, 16)
    except ValueError:
        return None
    return ":".join(parts)


def is_randomized_mac(mac: str | None) -> bool:
    norm = normalize_mac(mac)
    if not norm:
        return False
    first_octet = int(norm.split(":")[0], 16)
    return bool(first_octet & 0x02)
