# BÁO CÁO KHẢO SÁT HUGO SERVER CŨ & PHÂN LOẠI TÁI SỬ DỤNG

- Ngày khảo sát: `2026-12-26`
- Phạm vi: Khảo sát **chỉ đọc (read-only)** toàn bộ `D:\VIET PHAN MEM\Hugo Server` (tuyệt đối không chỉnh sửa, không sao chép secrets/IP/MAC/tọa độ thật).
- Mục tiêu: Xác định các module tái sử dụng cho nền tảng thương mại đa khách hàng **HUGO SMART HOME AI** (Python FastAPI Edge + React TypeScript PWA + Cloudflare Workers Cloud).

---

## 1. Tổng quan kiến trúc hệ thống cũ (`Hugo Server`)

- **Phần cứng hiện tại**: OPPO Find X5 Pro (Android 16 / ColorOS, non-root, ARM64, 12 GB RAM, 512 GB lưu trữ).
- **Stack cũ**: Termux Native (`Node.js 24`, `Nginx 1.31`, `FreeLLMAPI`, `go2rtc`, `FileBrowser`, `hugo-gate` Python, `runit` supervisor) + Ubuntu ARM64 PRoot (`n8n`, `OpenClaw`, `hugo-netmon` Python).
- **Đặc thù**: Hệ thống đơn gia đình (single-tenant), nhiều IP/MAC/tên phòng/thông số nhà cũ viết cứng trong code, truy cập ngoài qua `cloudflared` Quick Tunnel (`trycloudflare.com`) đăng ký vào D1 của website cũ.

---

## 2. Danh mục & Phân loại từng thành phần

| Thành phần (`Hugo Server`) | Vai trò & Giao thức chính | Phân loại | Định hướng cho `HUGO-SMART-HOME-AI` |
| :--- | :--- | :---: | :--- |
| `services/hugo-gate/protocol.py` | Parser chuẩn TMT Chow WBT01/OURANOS & máy trạng thái an toàn (thuần Python stdlib, sạch dữ liệu nhà cũ) | **REUSE_DIRECT** | Tái sử dụng trực tiếp làm lõi giao thức driver cổng TMT Chow |
| `.gitignore`, mẫu Nginx SSE/WS | Chặn secrets/DB/log; cấu hình `proxy_buffering off` cho SSE & WebSocket | **REUSE_DIRECT** | Dùng làm chuẩn tham chiếu |
| `services/hugo-gate/controller.py`, `storage.py`, `transports/*`, `tmt_auth.py` | Điều khiển cổng an toàn: khóa chỉ đọc mặc định, không auto-retry khi mất ACK, không xếp hàng offline, chặn AI camera tự mở, chống replay `request_id`; AWS IoT mTLS MQTT 3.1.1 + TUTK P2P | **NEEDS_NORMALIZATION** | Tách khỏi HTTP server raw socket sang FastAPI router; thêm `home_id`/`device_id`; bỏ hardcode nhà cũ; **cảnh báo rủi ro bản quyền/ToS** của `TMT_OAUTH_CLIENT` & thư viện `.so` TUTK |
| `dashboard/digital-twin.mjs` + `tests/digital-twin-test.mjs` | State-diffing engine, SSE fan-out + `Last-Event-ID` replay, chống flapping (45s), chẩn đoán theo topology | **NEEDS_NORMALIZATION** | Port `DigitalTwinEngine` sang Python FastAPI SSE; tách toàn bộ MAC/IP/model cố định khỏi `buildSmartDiagnosis`; port 10 kịch bản test sang `pytest` |
| `dashboard/gate-auto-open.mjs` + `test-gate-auto-open.mjs` | Tự động mở cổng <5s: quét AP cổng 2s, phân biệt hướng từ ngoài về/từ trong ra, xác thực đa yếu tố (TCP `:62078` + ICMP + không xung đột MAC↔IP), Apple Shortcuts webhook token 256-bit, cooldown & rearm | **NEEDS_NORMALIZATION** | Port máy trạng thái & 10 test sang Python; tổng quát hóa vượt khỏi iOS `:62078` & AP VNPT; bổ sung cơ chế chống giả mạo đa nền tảng (iOS + Android) |
| `dashboard/topology-sync.mjs` | Quét station list VNPT iGate GW240-H (HTTPS ASP) & Mesh EW30/EW12ST (`qcmap_auth`/`qcmap_web_cgi`, persistent session ~21ms, mutex lock) | **NEEDS_NORMALIZATION** | Tách thành interface `RouterApDriver`; giữ VNPT QCMAP/GW240 làm 1 plugin, bổ sung OpenWrt/UniFi/Omada/SNMPv3/ARP |
| `scripts/snmpv3-survey.py` | Khảo sát SNMPv3 chỉ đọc (`IF-MIB`, `BRIDGE-MIB`, `Q-BRIDGE-MIB`, `LLDP`), tạo `snmp.conf` tạm quyền `0600` (không lộ mật khẩu trên `ps`) | **NEEDS_NORMALIZATION** | Chuẩn hóa thành driver khảo sát switch/router SNMPv3 trong `drivers/` |
| `dashboard/camera-adapter.mjs` + `scripts/sync-go2rtc-config.mjs` | Dahua HTTP Digest CGI, RTSP snapshot (`ffmpeg`), điều phối `go2rtc` loopback `:1984` (9 luồng phụ MSE không transcode) | **NEEDS_NORMALIZATION** | Đưa danh sách camera vào SQLite + thêm ONVIF/Hikvision/RTSP driver; đồng bộ `go2rtc` qua REST API động |
| `services/hugo-netmon/smart_alerts.py` | Chống spam cảnh báo: cửa sổ xác nhận 120s, ức chế theo cha-con (parent/child suppression), gộp flapping, giữ ổn định khi phục hồi | **NEEDS_NORMALIZATION** | Tách khỏi bảng MAC/IP cứng và `dashboard.db`; dùng cho Alert Engine chuẩn |
| `services/hugo-netmon/vn-speedtest.py` | Speedtest Ookla VN thuần Python stdlib (6 luồng, bỏ warmup 1.2s) | **NEEDS_NORMALIZATION** | Bỏ ưu tiên cứng VNPT, **bật lại xác minh TLS** (cũ đang tắt `CERT_NONE`), cho phép cấu hình khu vực |
| `dashboard/solar-adapter.mjs` | Đọc Solarman V5 / Modbus `0x03` chỉ đọc cho Inverter Deye 5kW, lọc lỗi `0xFFFF` nửa đêm, rollup ngày/tháng | **NEEDS_NORMALIZATION** | Port thành driver `Smart Energy` (Solarman/Deye), tham số hóa IP/serial/giá điện/múi giờ theo từng nhà |
| `dashboard/tv-guardian.mjs` + `render-tv-poster.py` + `test-tv-guardian.mjs` | Kiểm soát thời gian xem Samsung Tizen (WS `:8002` + DLNA SOAP `:9197`), chống ăn gian, khóa lặp lại nếu mở lại TV (12 test) | **NEEDS_NORMALIZATION** | Tách Policy Engine khỏi driver Samsung-only để hỗ trợ thêm Android TV / LG về sau |
| `scripts/hugo-backup.sh` & `hugo-restore.sh` | Sao lưu SQLite nhất quán bằng `.backup`, mã hóa OpenSSL AES-256-CBC PBKDF2, kiểm tra SHA-256 | **NEEDS_NORMALIZATION** | Chuẩn hóa cho Linux/Termux đa nền tảng và tích hợp sao lưu lên Google Drive khách hàng |
| `dashboard/server.mjs` & `dashboard/network.mjs` | Monolith Node.js (~4.400 dòng), session lưu RAM, hardcode Termux/OPPO và toàn bộ mạng nhà cũ | **REDESIGN** | Thiết kế lại hoàn toàn bằng Python FastAPI phân lớp (routers, services, repositories, multi-tenant) |
| `dashboard/security-ai.mjs` | Nghe sự kiện Dahua NVR (`eventManager.cgi` SMD/IVS), auto-arm theo hiện diện/đêm, xác minh Vision AI qua FreeLLMAPI + gửi Zalo | **REDESIGN** | Giữ kiến trúc event-driven & auto-arm; thay FreeLLMAPI/Zalo/gửi ảnh mặt thô bằng AI Provider Gateway thương mại, kênh Push/Zalo hợp lệ, bảo vệ quyền riêng tư |
| `services/hugo-netmon/collector.py` & `daily_report.py` | Script PRoot đơn hộ, gọi `ping`/`nmap`/`termux-wifi` và gửi Zalo trực tiếp | **REDESIGN** | Xây async collector trên FastAPI, loại bỏ phụ thuộc `nmap` (giấy phép NPSL) và PRoot |
| `scripts/hugo-tunnel-runner.mjs` & `setup-hugo-tunnel.sh` | Dùng `cloudflared` Quick Tunnel (`trycloudflare.com`, dễ bị 429) | **REDESIGN** | Thay bằng kênh outbound WebSocket/TLS trực tiếp từ Hugo Box tới Cloudflare Durable Objects (không phụ thuộc Quick Tunnel) |
| `scripts/hugo-ctl.sh`, `hugo-boot.sh`, `hugo-health-monitor.sh` | Gắn chặt Termux `runit` + `termux-battery-status` + PRoot kill | **REDESIGN** | Thiết kế Watchdog/Health-check đa nền tảng (`systemd` cho Linux, `runit` cho Termux), có giới hạn restart & tự phục hồi |
| `dashboard/public/*` | Giao diện vanilla JS monolith (`network-center.js` 3.266 dòng) | **DROP** | Xây mới hoàn toàn bằng React + TypeScript + Vite + PWA (giữ ý tưởng UX sơ đồ mạng & tường 9 camera) |
| `OPENCLAW/*`, `n8n-workflows/*`, `services/*/gate-query.py`, `netmon-query.py`, `vn-speedtest.mjs`, `dns_util.py`, `scripts/set-*-creds.sh`, `scripts/*.ps1` | Workspace cá nhân cũ, Zalo bot lỗi thời (có token hardcode), n8n bị hạn chế giấy phép thương mại, CLI đơn hộ | **DROP** | Loại bỏ khỏi sản phẩm thương mại; thay bằng HUGO AI CORE (Tool Registry) và quy trình onboarding từ xa |

---

## 3. Kiểm tra giấy phép & Rủi ro thương mại hóa

| Thành phần bên thứ ba | Giấy phép xác minh | Đánh giá thương mại hóa | Quyết định |
| :--- | :--- | :--- | :--- |
| **go2rtc** | **MIT** | Cho phép nhúng, phân phối thương mại miễn phí (giữ thông báo bản quyền). | **ĐƯỢC DÙNG** |
| **FastAPI / Pydantic / Uvicorn / React / Vite / TypeScript** | **MIT** | Chuẩn mã nguồn mở thương mại an toàn. | **ĐƯỢC DÙNG** |
| **Cloudflare Workers / D1 / Pages / Durable Objects** | Dịch vụ Cloud (Free tier rõ ràng) | Kiểm soát chặt hạn mức; lưu ý **R2 yêu cầu thẻ thanh toán** để bật nên chỉ bật khi được chủ dự án duyệt. | **ĐƯỢC DÙNG (theo pha)** |
| **OpenClaw** | **MIT** | Có thể dùng làm agent bổ trợ nếu tách sạch khỏi skill pack không rõ nguồn gốc trong `OPENCLAW/skills/`. | **CHỈ DÙNG BỔ TRỢ (KHÔNG BẮT BUỘC)** |
| **FreeLLMAPI** | **MIT** (mã nguồn) nhưng điều khoản/mục đích thiết kế cho thử nghiệm cá nhân; nhiều free-tier LLM cấm dùng thương mại hoặc dùng prompt để huấn luyện | Không được dùng làm trụ cột duy nhất cho Production thương mại. | **CHỈ DÙNG THỬ NGHIỆM / DEV** |
| **n8n** | **Sustainable Use License (SUL)** | **Cấm nhúng** làm automation engine trong sản phẩm thương mại bán cho khách hàng hoặc cho khách cấu hình workflow qua UI/AI nếu không mua giấy phép Embed. | **LOẠI BỎ** (xây Automation Engine riêng) |
| **nmap** | **NPSL** (Nmap Public Source License) | Hạn chế phân phối thương mại đóng gói kèm phần mềm trả phí. | **LOẠI BỎ** (dùng ARP/ICMP/TCP/mDNS/SSDP/SNMP thuần Python) |
| **TUTK `libIOTCAPIs.so` / `libRDTAPIs.so` & `TMT_OAUTH_CLIENT`** | Độc quyền của nhà cung cấp / trích xuất từ ứng dụng di động | Rủi ro pháp lý/ToS nếu đóng gói bán hàng loạt mà chưa có thỏa thuận đối tác TMT. | **CẦN ĐÁNH GIÁ & TÁCH PLUGIN RIÊNG** (ưu tiên relay/cảm biến mở hoặc API đối tác chính thức cho thương mại) |
| **Termux / Termux:API** | **GPLv3** | Chỉ dùng như môi trường cài đặt trên thiết bị Android thử nghiệm do khách/kỹ thuật viên cài; không nhúng tĩnh vào mã nguồn đóng. | **CHỈ LÀ MÔI TRƯỜNG CHẠY (NẾU DÙNG ANDROID)** |
