from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any


@dataclass
class NetworkNodeSnapshot:
    node_id: str
    label: str
    category: str  # gateway | ap | switch | camera | device
    online: bool
    parent_id: str | None = None
    ap_id: str | None = None
    ip: str | None = None
    rssi_dbm: int | None = None


@dataclass
class TwinEvent:
    event_id: int
    ts: float
    event_type: str
    node_id: str
    detail: dict[str, Any] = field(default_factory=dict)


class DigitalTwinEngine:
    """Normalized state-diffing network twin with anti-flapping and generic topology diagnosis.

    Zero hardcoded home IPs, MACs, or vendor models.
    """

    def __init__(self, *, offline_grace_sec: float = 45.0, max_events: int = 200) -> None:
        self.offline_grace_sec = offline_grace_sec
        self._state: dict[str, NetworkNodeSnapshot] = {}
        self._pending_offline: dict[str, float] = {}
        self._events: deque[TwinEvent] = deque(maxlen=max_events)
        self._seq = 0
        self._seeded = False

    def _emit(self, event_type: str, node_id: str, detail: dict[str, Any], now: float) -> TwinEvent:
        self._seq += 1
        ev = TwinEvent(event_id=self._seq, ts=now, event_type=event_type, node_id=node_id, detail=detail)
        self._events.append(ev)
        return ev

    def evaluate_snapshot(
        self,
        nodes: list[NetworkNodeSnapshot],
        now: float | None = None,
    ) -> list[TwinEvent]:
        ts = time.monotonic() if now is None else now
        emitted: list[TwinEvent] = []

        if not self._seeded:
            for n in nodes:
                self._state[n.node_id] = n
            self._seeded = True
            return emitted  # Zero boot-storm on initial seed

        for n in nodes:
            prev = self._state.get(n.node_id)
            if prev is None:
                self._state[n.node_id] = n
                emitted.append(self._emit("device.discovered", n.node_id, {"label": n.label, "category": n.category}, ts))
                continue

            if n.online:
                self._pending_offline.pop(n.node_id, None)
                if not prev.online:
                    emitted.append(self._emit("device.online", n.node_id, {"label": n.label}, ts))
                if prev.ap_id and n.ap_id and prev.ap_id != n.ap_id:
                    emitted.append(
                        self._emit(
                            "device.roamed",
                            n.node_id,
                            {"from_ap": prev.ap_id, "to_ap": n.ap_id},
                            ts,
                        )
                    )
                self._state[n.node_id] = n
            else:
                if prev.online:
                    first_miss = self._pending_offline.setdefault(n.node_id, ts)
                    if (ts - first_miss) >= self.offline_grace_sec:
                        self._state[n.node_id] = n
                        self._pending_offline.pop(n.node_id, None)
                        emitted.append(
                            self._emit("device.offline", n.node_id, {"label": n.label, "grace_sec": self.offline_grace_sec}, ts)
                        )
                else:
                    self._state[n.node_id] = n

        return emitted

    def replay_since(self, last_event_id: int) -> tuple[list[TwinEvent], bool]:
        if not self._events:
            return [], False
        oldest = self._events[0].event_id
        if last_event_id > 0 and last_event_id < oldest - 1:
            return [], True  # snapshot_required
        return [e for e in self._events if e.event_id > last_event_id], False

    def diagnose_root_cause(self) -> dict[str, Any]:
        """Generic topology-aware root-cause analysis (parent-child suppression)."""
        offline_nodes = [n for n in self._state.values() if not n.online]
        if not offline_nodes:
            return {"status": "healthy", "root_causes": [], "suppressed_children": []}

        offline_ids = {n.node_id for n in offline_nodes}
        root_causes = []
        suppressed = []
        for n in offline_nodes:
            if n.parent_id and n.parent_id in offline_ids:
                suppressed.append({"node_id": n.node_id, "label": n.label, "parent_id": n.parent_id})
            else:
                root_causes.append({"node_id": n.node_id, "label": n.label, "category": n.category})
        return {
            "status": "degraded",
            "root_causes": root_causes,
            "suppressed_children": suppressed,
        }
