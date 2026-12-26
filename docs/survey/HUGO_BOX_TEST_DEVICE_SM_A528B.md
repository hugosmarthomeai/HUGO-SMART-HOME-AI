# BÁO CÁO KHẢO SÁT PHẦN CỨNG HUGO BOX THỬ NGHIỆM #1 — SAMSUNG SM-A528B

- Ngày khảo sát: `2026-12-26`
- Trạng thái: Đã xác minh độc lập hoàn toàn với thiết bị `Hugo Server` cũ (OPPO Find X5 Pro).

## 1. Thông số phần cứng & hệ điều hành đã xác minh

| Hạng mục | Kết quả đo thực tế |
| :--- | :--- |
| Thiết bị | Samsung Galaxy A52s 5G (`SM-A528B`, `a52sxq`) |
| CPU / SoC | Qualcomm Snapdragon 778G (`QTI SM7325`, 8 nhân, `arm64-v8a` / `aarch64`) |
| RAM | 8 GB vật lý (`7.541.152 kB` kernel thấy; `3,87 GB` trống lúc khảo sát; Swap `4 GB`) |
| Bộ nhớ trong | `106 GB` phân vùng người dùng, **`71 GB` khả dụng** |
| Hệ điều hành | Android 14 (SDK 34), Samsung One UI `6.1`, Security Patch `2025-09-01` |
| Kernel & Bảo mật | Linux `5.4.254` `aarch64`, SELinux `Enforcing`, **không root** |
| Mạng | Wi-Fi `wlan0` UP (hỗ trợ IPv4/IPv6; không có cổng Ethernet tích hợp sẵn, có thể gắn USB-C to Ethernet nếu cần) |
| Giải mã video phần cứng | Qualcomm `c2.qti.avc.decoder` (H.264 + low-latency) & `c2.qti.hevc.decoder` (H.265 + low-latency); kết hợp `go2rtc` chuyển tiếp không transcode |
| Pin & Nhiệt độ | `100%`, `37,6°C` lúc cắm USB (khuyến nghị bật **Bảo vệ pin 80%** trên Samsung One UI khi chạy 24/7) |
| Môi trường đã cài sẵn | `com.termux`, `com.termux.boot` |

## 2. Giới hạn nền tảng & Biện pháp xử lý

1. **Android 14 Phantom Process Killer**: Đang ở mặc định (`null` = giới hạn 32 tiến trình con) → cần tắt giới hạn qua ADB (`settings_enable_monitor_phantom_procs=false`, `max_phantom_processes=2147483647`).
2. **Quản lý pin Samsung One UI**: Cần đặt **Termux** và **Termux:Boot** sang chế độ pin **Không giới hạn (Unrestricted)** và bật **Bảo vệ pin tối đa (80%)**.
3. **Port `< 1024` bị cấm (`EACCES`)**: Dùng cổng `8090` (FastAPI Edge) và `1984` (`go2rtc` loopback); kết nối ra Cloud dùng **outbound HTTPS/WSS**, không cần mở port router.
4. **Tự khởi động sau reboot (FBE)**: `Termux:Boot` chạy sau lần mở khóa màn hình đầu tiên sau khi khởi động lại máy.
5. **Kết nối Wi-Fi ban đầu**: Không giả định tạo được Captive Portal trên Android non-root; cấu hình Wi-Fi qua cài đặt Android hoặc USB-C Ethernet.

## 3. Phương án cài đặt được chọn

- Chạy **Termux Native** (`Python 3` + `FastAPI` + `SQLite WAL` + `runit` / `termux-services` + `go2rtc` ARM64), **không cần PRoot/Ubuntu/n8n** cho lõi Hugo Server giúp tiết kiệm tối đa RAM và nhiệt độ.
- Khởi tạo ở **trạng thái xuất xưởng sạch (`SHADOW_MODE=true`)**, không sao chép bất kỳ dữ liệu nào từ `Hugo Server` cũ.
