from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass, field


@dataclass
class BoundedWatchdog:
    """Self-healing watchdog with sliding-window restart cap to prevent crash loops."""

    max_restarts: int = 3
    window_sec: float = 300.0
    _history: dict[str, deque[float]] = field(default_factory=dict)

    def record_and_allow_restart(self, service_name: str, now: float | None = None) -> bool:
        ts = time.monotonic() if now is None else now
        bucket = self._history.setdefault(service_name, deque())
        while bucket and (ts - bucket[0]) > self.window_sec:
            bucket.popleft()
        if len(bucket) >= self.max_restarts:
            return False
        bucket.append(ts)
        return True

    def recent_restarts(self, service_name: str, now: float | None = None) -> int:
        ts = time.monotonic() if now is None else now
        bucket = self._history.get(service_name)
        if not bucket:
            return 0
        while bucket and (ts - bucket[0]) > self.window_sec:
            bucket.popleft()
        return len(bucket)
