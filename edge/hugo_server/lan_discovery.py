from __future__ import annotations

import concurrent.futures
import socket
import subprocess
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any


PROBE_PORTS = (80, 443, 554, 8001, 8002, 8080, 8899, 62078)


@dataclass(frozen=True)
class LanNeighbor:
    ip: str
    mac: str
    state: str
    interface: str
    category: str
    confidence: str
    open_ports: list[int]
    discovery_method: str = "tcp"
    suggested_driver: str = "generic"
    hint: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "ip": self.ip,
            "mac": self.mac,
            "state": self.state,
            "interface": self.interface,
            "category": self.category,
            "confidence": self.confidence,
            "open_ports": self.open_ports,
            "discovery_method": self.discovery_method,
            "suggested_driver": self.suggested_driver,
            "hint": self.hint,
        }


def get_local_ipv4() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("1.1.1.1", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        return None
    return None


def _probe_tcp(ip: str, port: int, timeout: float = 0.2) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def _ping_once(ip: str) -> bool:
    try:
        res = subprocess.run(
            ["ping", "-c", "1", "-W", "1", ip],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=1.6,
        )
        return res.returncode == 0
    except Exception:  # noqa: BLE001
        return False


def _ssdp_discover(timeout: float = 1.2) -> dict[str, str]:
    """Read-only UPnP/SSDP M-SEARCH multicast discovery (TVs, routers, media devices)."""
    hints: dict[str, str] = {}
    msg = (
        "M-SEARCH * HTTP/1.1\r\n"
        "HOST: 239.255.255.250:1900\r\n"
        'MAN: "ssdp:discover"\r\n'
        "MX: 1\r\n"
        "ST: ssdp:all\r\n\r\n"
    ).encode("ascii")
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        sock.settimeout(timeout)
        sock.sendto(msg, ("239.255.255.250", 1900))
        while True:
            try:
                data, addr = sock.recvfrom(2048)
                ip = addr[0]
                text = data.decode("utf-8", errors="ignore")
                server_line = ""
                for line in text.splitlines():
                    if line.lower().startswith("server:"):
                        server_line = line.split(":", 1)[1].strip()[:64]
                        break
                if ip not in hints or server_line:
                    hints[ip] = server_line or "UPnP/SSDP"
            except socket.timeout:
                break
        sock.close()
    except OSError:
        pass
    return hints


def _infer_device_meta(ip: str, open_ports: list[int], hint: str = "") -> tuple[str, str, str]:
    low_hint = hint.lower()
    if ip.endswith(".1"):
        return "router", "inferred", "router_snmp_or_http"
    if 554 in open_ports:
        return "camera", "inferred", "camera_onvif_rtsp"
    if 8001 in open_ports or 8002 in open_ports or "samsung" in low_hint or "tizen" in low_hint or "tv" in low_hint:
        return "smart_tv", "inferred", "tv_tizen_or_dlna"
    if 8899 in open_ports:
        return "solar_inverter", "inferred", "energy_solarman_v5"
    if 62078 in open_ports:
        return "iphone_or_ios", "inferred", "hugo_connect_ios"
    if 80 in open_ports or 443 in open_ports or 8080 in open_ports:
        return "network_or_iot", "inferred", "generic_http_iot"
    if hint:
        return "iot_upnp", "inferred", "generic_upnp"
    return "phone_or_client", "unknown", "generic_client"


def _scan_host(ip: str, local_ip: str, ssdp_hints: dict[str, str]) -> dict[str, Any] | None:
    if ip == local_ip:
        return LanNeighbor(
            ip=ip,
            mac="local-box",
            state="ONLINE",
            interface="wlan0",
            category="hugo_box",
            confidence="verified",
            open_ports=[8090],
            discovery_method="self",
            suggested_driver="hugo_edge",
            hint="HUGO BOX",
        ).to_dict()

    alive_icmp = _ping_once(ip)
    open_ports = [p for p in PROBE_PORTS if _probe_tcp(ip, p)]
    hint = ssdp_hints.get(ip, "")

    if not alive_icmp and not open_ports and not hint:
        return None

    methods = []
    if alive_icmp:
        methods.append("icmp")
    if open_ports:
        methods.append("tcp")
    if hint:
        methods.append("ssdp")

    category, confidence, driver = _infer_device_meta(ip, open_ports, hint)
    return LanNeighbor(
        ip=ip,
        mac="android-selinux-restricted",
        state="REACHABLE",
        interface="wlan0",
        category=category,
        confidence=confidence,
        open_ports=open_ports,
        discovery_method="+".join(methods),
        suggested_driver=driver,
        hint=hint,
    ).to_dict()


def discover_lan_full(*, max_devices: int = 128) -> dict[str, Any]:
    """Read-only full LAN discovery combining OS neighbor table + SSDP + ICMP ping sweep + TCP ports."""
    local_ip = get_local_ipv4()
    subnet_cidr = f"{'.'.join(local_ip.split('.')[:3])}.0/24" if local_ip else "unknown"
    scanned_at = datetime.now(timezone.utc).isoformat()

    if not local_ip:
        return {"subnet_cidr": subnet_cidr, "scanned_at": scanned_at, "devices": []}

    # 1. Read OS neighbor table if permitted (Linux ARM64/x86-64)
    neigh_macs: dict[str, str] = {}
    try:
        out = subprocess.check_output(["ip", "-4", "neigh", "show"], text=True, stderr=subprocess.DEVNULL, timeout=3)
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 5 and "lladdr" in parts and parts[-1] not in ("FAILED", "INCOMPLETE"):
                neigh_macs[parts[0]] = parts[parts.index("lladdr") + 1].lower()
    except Exception:  # noqa: BLE001
        pass

    # 2. SSDP/UPnP multicast discovery
    ssdp_hints = _ssdp_discover(timeout=1.1)

    # 3. Parallel ICMP + TCP sweep across local /24
    prefix = ".".join(local_ip.split(".")[:3])
    candidates = [f"{prefix}.{i}" for i in range(1, 255)]
    found: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=64) as pool:
        for res in pool.map(lambda ip: _scan_host(ip, local_ip, ssdp_hints), candidates):
            if res:
                if res["ip"] in neigh_macs:
                    res["mac"] = neigh_macs[res["ip"]]
                found.append(res)
                if len(found) >= max_devices:
                    break

    found.sort(key=lambda d: [int(x) for x in d["ip"].split(".")])
    return {
        "subnet_cidr": subnet_cidr,
        "local_ip": local_ip,
        "scanned_at": scanned_at,
        "devices": found,
    }


def discover_lan_neighbors(*, probe_ports: bool = True, max_devices: int = 128) -> list[dict[str, Any]]:
    return discover_lan_full(max_devices=max_devices)["devices"]
