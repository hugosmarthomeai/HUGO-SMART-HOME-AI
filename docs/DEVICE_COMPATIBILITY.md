# DEVICE COMPATIBILITY & HARDWARE MATRIX — HUGO SMART HOME AI

Phiên bản: `v1.0` | Ngày: `2026-12-26`

---

## 1. Nền tảng phần cứng Hugo Box hỗ trợ về mặt kiến trúc

Hugo Server (`Python 3.12+` + `FastAPI` + `SQLite` + `go2rtc`) được thiết kế độc lập phần cứng, **không giả định mọi nền tảng có quyền phần cứng và tăng tốc video như nhau**:

| Nền tảng mục tiêu | Supervisor | Tự khởi động | Giới hạn nền tảng cần lưu ý | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **Linux ARM64** (Orange Pi / Raspberry Pi / SBC) | `systemd` | Tốt (native) | Ưu tiên kiểm tra giải mã phần cứng V4L2/RKMPP, nhiệt độ & nguồn ổn định | Sẵn sàng thiết kế |
| **Linux x86-64 / Mini PC** (N100 / x86 tiết kiệm điện) | `systemd` | Tốt (native) | Hiệu năng mạnh nhất cho nhiều luồng camera & AI local; kiểm tra điện năng | Sẵn sàng thiết kế |
| **TV Box Linux / Armbian tương thích** | `systemd` | Phụ thuộc ROM | Kiểm tra ổn định Wi-Fi/Ethernet, tản nhiệt và eMMC | Chờ khảo sát thiết bị thật |
| **Android + Termux** (thử nghiệm) | `runit` (`termux-services`) | Cần mở khóa màn hình sau reboot (FBE) | Cấm bind port `<1024`, quản lý pin OEM, Android 14 Phantom Process Killer (đã tắt qua ADB), không tự tạo Captive Portal ổn định | **Đã khảo sát thật: Samsung SM-A528B** (`docs/survey/HUGO_BOX_TEST_DEVICE_SM_A528B.md`) |

> [!IMPORTANT]
> Khi chủ dự án cung cấp thiết bị Hugo Box thử nghiệm ở **Bước 10**, đội ngũ sẽ chạy quy trình khảo sát phần cứng đầy đủ (CPU, kiến trúc, RAM, bộ nhớ, HĐH, Wi-Fi/Ethernet, khả năng giải mã video, chạy nền, tự khởi động, nhiệt độ, điện năng) trước khi chọn phương án cài đặt và trước khi đề xuất cấu hình thương mại tối thiểu sau 30 ngày thử nghiệm.

---

## 2. Ma trận Driver thiết bị & Giao thức

| Nhóm thiết bị | Giao thức / Hãng hỗ trợ | Nguồn gốc | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Router / Wi-Fi AP** | SNMPv3 (read-only), ARP/ICMP/mDNS/SSDP, VNPT iGate/Mesh QCMAP (plugin) | Chuẩn hóa từ `topology-sync.mjs` + `snmpv3-survey.py` | Planned (Bước 11) |
| **Router / Wi-Fi AP (mở rộng)** | OpenWrt (ubus/LuCI), UniFi, TP-Link Omada | Kiến trúc plugin `RouterApDriver` | Backlog |
| **Camera / NVR** | ONVIF, RTSP, Dahua HTTP Digest CGI (bao gồm sự kiện SMD/IVS), Hikvision ISAPI, `go2rtc` passthrough | Chuẩn hóa từ `camera-adapter.mjs` + `security-ai.mjs` | Planned (Bước 11) |
| **Cổng thông minh** | TMT Chow (Cloud MQTT mTLS / Local), chuẩn mở Relay/MQTT/HTTP | Tái sử dụng `protocol.py` + chuẩn hóa `hugo-gate` | Planned (Bước 11) |
| **Điện thoại thành viên** | iPhone (Apple Shortcuts + Personal Automation), Android (PWA / app bổ trợ về sau) | Thiết kế mới + tái dùng webhook token | Planned (Bước 11) |
| **Năng lượng mặt trời** | Solarman V5 / Deye Modbus `0x03` (read-only) | Chuẩn hóa từ `solar-adapter.mjs` | Module mở rộng (Bước 13) |
| **Smart TV** | Samsung Tizen (WS `:8002` + DLNA), mở rộng Android TV / LG | Chuẩn hóa từ `tv-guardian.mjs` | Module mở rộng (Bước 13) |
| **Điều hòa (Smart AC)** | Wi-Fi API chính thức / LAN protocol / IR Gateway (phân biệt rõ lệnh IR đã gửi và trạng thái thật) | Kiến trúc manifest sẵn sàng | Module mở rộng (Bước 13) |
| **Chiếu sáng & Tưới cây** | MQTT, HTTP, cảm biến IoT | Kiến trúc manifest sẵn sàng | Module mở rộng (Bước 13) |

---

## 3. Ma trận Giấy phép bên thứ ba (Đã rà soát cho thương mại hóa)

- **Được phép dùng thương mại (MIT / Apache-2.0 / BSD)**: `React`, `TypeScript`, `Vite`, `FastAPI`, `Pydantic`, `Uvicorn`, `SQLite` (Public Domain), `go2rtc` (MIT), `cloudflared` (Apache-2.0), `OpenClaw` (MIT — chỉ dùng bổ trợ nếu cần, bỏ skill pack không rõ nguồn).
- **Không đưa vào Production thương mại**:
  - `n8n` (Sustainable Use License — cấm nhúng thương mại) → thay bằng Automation Engine riêng.
  - `nmap` (NPSL) → thay bằng khảo sát mạng thuần Python (ARP/ICMP/TCP/mDNS/SSDP/SNMP).
  - `FreeLLMAPI` (điều khoản mục đích thử nghiệm cá nhân) → chỉ dùng tối đa ở môi trường thử nghiệm/dev, không phụ thuộc cho Production.
  - `TUTK libIOTCAPIs.so` / `TMT_OAUTH_CLIENT` → tách riêng thành plugin tùy chọn, cần đánh giá pháp lý/đối tác trước khi đóng gói bán thương mại đại trà.
