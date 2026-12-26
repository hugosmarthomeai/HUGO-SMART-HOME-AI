from __future__ import annotations

import socket
import struct
from typing import Any


def _modbus_crc16(data: bytes) -> int:
    crc = 0xFFFF
    for b in data:
        crc ^= b
        for _ in range(8):
            if crc & 1:
                crc = (crc >> 1) ^ 0xA001
            else:
                crc >>= 1
    return crc


def build_solarman_v5_read_frame(logger_serial: int, start_reg: int, count: int, seq: int = 1) -> bytes:
    """Build strictly read-only Solarman V5 frame wrapping Modbus FC 0x03 (Read Holding Registers)."""
    # Modbus RTU payload: slave=1, fc=0x03, start_reg (BE), count (BE), crc16 (LE)
    modbus_body = struct.pack(">BBHH", 0x01, 0x03, start_reg, count)
    crc = _modbus_crc16(modbus_body)
    modbus_frame = modbus_body + struct.pack("<H", crc)

    # Solarman V5 payload: frame_type=0x02, sensor_type=0x0000, delivery_time=0, power_on=0, offset=0
    v5_payload = struct.pack("<BHIII", 0x02, 0x0000, 0, 0, 0) + modbus_frame
    length = len(v5_payload)

    # Header: start=0xA5, length(2 LE), control=0x4510(2 LE), seq(2 LE), logger_serial(4 LE)
    header = struct.pack("<BHHHI", 0xA5, length, 0x4510, seq & 0xFFFF, logger_serial & 0xFFFFFFFF)
    checksum = sum(header[1:] + v5_payload) & 0xFF
    return header + v5_payload + bytes([checksum, 0x15])


def _extract_modbus_registers(resp: bytes) -> list[int] | None:
    if len(resp) < 30 or resp[0] != 0xA5 or resp[-1] != 0x15:
        return None
    # Search for Modbus RTU reply header: slave=0x01, fc=0x03, byte_count
    for idx in range(20, min(len(resp) - 5, 36)):
        if resp[idx] == 0x01 and resp[idx + 1] == 0x03:
            byte_count = resp[idx + 2]
            if byte_count > 0 and byte_count % 2 == 0 and idx + 3 + byte_count + 2 <= len(resp):
                reg_bytes = resp[idx + 3 : idx + 3 + byte_count]
                return [struct.unpack(">H", reg_bytes[i : i + 2])[0] for i in range(0, byte_count, 2)]
    return None


def _s16(val: int) -> int:
    return val - 65536 if val >= 32768 else val


def discover_solarman_loggers(timeout: float = 1.5) -> list[dict[str, Any]]:
    """Read-only UDP 48899 discovery for Solarman V5 data loggers (no password required)."""
    found: list[dict[str, Any]] = []
    seen: set[str] = set()
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.settimeout(timeout)
        sock.sendto(b"WIFIKIT-214028-READ", ("255.255.255.255", 48899))
        while True:
            try:
                data, addr = sock.recvfrom(512)
                text = data.decode("utf-8", errors="ignore").strip()
                parts = [p.strip() for p in text.split(",")]
                if len(parts) >= 3 and parts[2].isdigit():
                    ip = parts[0] or addr[0]
                    if ip in seen:
                        continue
                    seen.add(ip)
                    found.append({"ip": ip, "mac": parts[1], "logger_serial": int(parts[2])})
            except socket.timeout:
                break
        sock.close()
    except OSError:
        pass
    return found


def _read_reg_block(ip: str, logger_serial: int, start_reg: int, count: int, seq: int) -> list[int] | None:
    frame = build_solarman_v5_read_frame(logger_serial, start_reg, count, seq=seq)
    try:
        with socket.create_connection((ip, 8899), timeout=3.0) as s:
            s.settimeout(3.0)
            s.sendall(frame)
            resp = s.recv(1024)
            return _extract_modbus_registers(resp)
    except OSError:
        return None


def poll_deye_solarman_readonly(ip: str, logger_serial: int) -> dict[str, Any] | None:
    """Strictly read-only Modbus 0x03 poll for Deye single-phase hybrid inverters via Solarman V5."""
    regs_power = _read_reg_block(ip, logger_serial, 168, 30, seq=1)
    if not regs_power or len(regs_power) < 22:
        return None

    # Standard Deye 5kW register offsets relative to 168:
    # 184 (idx 16) = Battery SOC (%), 186 (idx 18) = PV1 Power (W), 187 (idx 19) = PV2 Power (W)
    # 190 (idx 22) = Battery Power (W, signed: negative=charging, positive=discharging)
    # 178 (idx 10) = Load Power (W)
    soc = regs_power[16] if regs_power[16] <= 100 else None
    pv1_w = regs_power[18] if regs_power[18] != 0xFFFF else 0
    pv2_w = regs_power[19] if regs_power[19] != 0xFFFF else 0
    pv_total_w = pv1_w + pv2_w
    batt_w = _s16(regs_power[22]) if len(regs_power) > 22 else 0
    load_w = regs_power[10] if regs_power[10] != 0xFFFF else 0

    if batt_w < -30:
        batt_state = "Đang sạc"
    elif batt_w > 30:
        batt_state = "Đang xả"
    else:
        batt_state = "Ổn định"

    return {
        "online": True,
        "ip": ip,
        "logger_serial": logger_serial,
        "pv_power_w": pv_total_w,
        "pv_power_kw": round(pv_total_w / 1000.0, 2),
        "battery_soc": soc,
        "battery_power_w": batt_w,
        "battery_state": batt_state,
        "load_power_w": load_w,
    }
