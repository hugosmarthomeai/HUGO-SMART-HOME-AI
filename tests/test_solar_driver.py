from __future__ import annotations

import struct
from hugo_drivers.solar_solarman import (
    _extract_modbus_registers,
    build_solarman_v5_read_frame,
)


def test_solarman_v5_frame_is_strictly_readonly_fc03() -> None:
    frame = build_solarman_v5_read_frame(logger_serial=1234567890, start_reg=168, count=30, seq=1)
    assert frame[0] == 0xA5
    assert frame[-1] == 0x15
    # Verify Modbus FC 0x03 (Read Holding Registers) appears in payload
    assert b"\x01\x03\x00\xa8\x00\x1e" in frame


def test_extract_modbus_registers_parses_valid_reply() -> None:
    # Build synthetic Solarman V5 wrapper around Modbus FC 0x03 reply with 2 registers [85, 2400]
    header = bytes([0xA5]) + b"\x00" * 24
    modbus_reply = bytes([0x01, 0x03, 0x04]) + struct.pack(">HH", 85, 2400) + b"\x00\x00"
    packet = header + modbus_reply + bytes([0x00, 0x15])
    regs = _extract_modbus_registers(packet)
    assert regs == [85, 2400]
