from __future__ import annotations

import concurrent.futures
import socket
import subprocess
from dataclasses import dataclass
from typing import Any


PROBE_PORTS = (80, 443, 554, 8001, 8080, 8899, 62078)


@dataclass(frozen=True)
class LanNeighbor:
    ip: str
    mac: str
    state: str
    interface: str
    category: str
    confidence: str
    open_ports: list[int]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ip": self.ip,
            "mac": self.mac,
            "state": self.state,
            "interface": self.interface,
            "category": self.category,
            "confidence": self.confidence,
            "open_ports": self.open_ports,
        }


def _get_local_ipv4() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("1.1.1.1", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        return None
    return None


def _probe_tcp(ip: str, port: int, timeout: float = 0.22) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def _infer_category(ip: str, open_ports: list[int]) -> tuple[str, str]:
    if ip.endswith(".1"):
        return "router", "inferred"
    if 554 in open_ports:
        return "camera", "inferred"
    if 8001 in open_ports or 8002 in open_ports:
        return "smart_tv", "inferred"
    if 8899 in open_ports:
        return "solar_inverter", "inferred"
    if 62078 in open_ports:
        return "iphone_or_ios", "inferred"
    if 80 in open_ports or 443 in open_ports or 8080 in open_ports:
        return "network_or_iot", "inferred"
    return "device", "unknown"


def _scan_single_ip(ip: str, local_ip: str) -> dict[str, Any] | None:
    open_ports = [p for p in PROBE_PORTS if _probe_tcp(ip, p)]
    if not open_ports and ip != local_ip:
        return None
    category, confidence = ("hugo_box", "verified") if ip == local_ip else _infer_category(ip, open_ports)
    return LanNeighbor(
        ip=ip,
        mac="android-selinux-restricted",
        state="REACHABLE",
        interface="wlan0",
        category=category,
        confidence=confidence,
        open_ports=open_ports,
    ).to_dict()


def discover_lan_neighbors(*, probe_ports: bool = True, max_devices: int = 64) -> list[dict[str, Any]]:
    """Read-only LAN discovery: uses Linux neighbor table when permitted, falls back to fast TCP port sweep on Android 14+ SELinux."""
    found: list[dict[str, Any]] = []
    seen_ips: set[str] = set()

    # 1. Try OS neighbor table first (works on Linux ARM64/x86-64)
    try:
        out = subprocess.check_output(["ip", "-4", "neigh", "show"], text=True, stderr=subprocess.DEVNULL, timeout=4)
        for line in out.splitlines():
            parts = line.split()
            if len(parts) < 5 or "lladdr" not in parts:
                continue
            ip = parts[0]
            if ip in seen_ips or ip.startswith("127."):
                continue
            ll_idx = parts.index("lladdr")
            if ll_idx + 1 >= len(parts):
                continue
            mac = parts[ll_idx + 1].lower()
            iface = parts[parts.index("dev") + 1] if "dev" in parts else "wlan0"
            state = parts[-1]
            if state in ("FAILED", "INCOMPLETE"):
                continue
            seen_ips.add(ip)
            ports = [p for p in PROBE_PORTS if _probe_tcp(ip, p)] if probe_ports else []
            category, confidence = _infer_category(ip, ports)
            found.append(
                LanNeighbor(
                    ip=ip,
                    mac=mac,
                    state=state,
                    interface=iface,
                    category=category,
                    confidence=confidence,
                    open_ports=ports,
                ).to_dict()
            )
            if len(found) >= max_devices:
                return found
    except Exception:  # noqa: BLE001
        pass

    if found:
        return found

    # 2. Android 14+ SELinux fallback: non-invasive read-only TCP sweep of detected local /24 subnet
    local_ip = _get_local_ipv4()
    if not local_ip:
        return []
    prefix = ".".join(local_ip.split(".")[:3])
    candidates = [f"{prefix}.{i}" for i in range(1, 255)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=64) as pool:
        for res in pool.map(lambda ip: _scan_single_ip(ip, local_ip), candidates):
            if res:
                found.append(res)
                if len(found) >= max_devices:
                    break

    found.sort(key=lambda d: [int(x) for x in d["ip"].split(".")])
    return found
