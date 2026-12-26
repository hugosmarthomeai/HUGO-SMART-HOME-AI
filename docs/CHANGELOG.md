# CHANGELOG — HUGO SMART HOME AI

## [0.1.0] - 2026-12-26

### Added
- Hoàn tất khảo sát chỉ đọc toàn bộ dự án `Hugo Server` cũ và phân loại tái sử dụng + kiểm tra giấy phép bên thứ ba (`docs/survey/LEGACY_HUGO_SERVER_AUDIT.md`).
- Khởi tạo dự án độc lập `D:\VIET PHAN MEM\HUGO SMART HOME AI\HUGO-SMART-HOME-AI` với 12 nhóm thư mục chuẩn và Git repository riêng (`main`).
- Thiết lập bộ quy tắc CyberX Superpowers v1.4 cho dự án (`CYBERX_PROJECT_RULES.md`, `CYBERX_PROJECT_PROFILE.md`, `AGENTS.md`, `docs/cyberx/constitution.md`).
- Sao chép tài nguyên logo gốc HUGO CORE vào `assets/brand/hugo-smart-home-ai-logo.png`.
- Tạo đầy đủ bộ tài liệu quản lý dự án: `PRODUCT_BASELINE.md`, `PROJECT_MASTER_PLAN.md`, `ARCHITECTURE.md`, `SECURITY_POLICY.md`, `DEVICE_COMPATIBILITY.md`, `DEPLOYMENT_GUIDE.md`, `TEST_PLAN.md`, `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`, `.gitignore`, `.env.example`.
- Khởi tạo mã nguồn nền tảng Bước 6:
  - `cloud/api/`: Cloudflare Workers (Hono + TypeScript + Durable Object `BoxGateway`), migration D1 multi-tenant `migrations/0001_init.sql` (13 bảng), kiểm thử `vitest` (4/4 PASS) và `tsc --noEmit` (PASS).
  - `edge/hugo_server/`: FastAPI + SQLite WAL trạng thái xuất xưởng sạch (`SHADOW_MODE=true` mặc định), môi trường `.venv` cô lập trên ổ D, kiểm thử `pytest` (2/2 PASS).
- Hoàn thiện Bước 7 & Bước 8:
  - `cloud/api/`: Hoàn thiện Auth SĐT E.164 + OTP Provider module (chặn Mock OTP ngoài dev), PBKDF2-SHA256, JWT HS256, quản lý phiên, Multi-tenant Homes/Members/RBAC, Box one-time activation, và Admin APIs; kiểm thử thật trên SQLite (`vitest` 4/4 PASS).
  - `apps/web/`: Ứng dụng khách hàng **HUGO SMART HOME AI** (React + TS + Vite + PWA Manifest + Service Worker + bộ 5 icon sinh từ logo HUGO CORE + nút **Tạo lối tắt** tự ẩn ở `standalone` & hướng dẫn iOS theo phiên bản + 19 module menu có ghim yêu thích + Dark/Light + Chế độ nhẹ). `vite build` PASS.
  - `apps/admin/`: Trang quản trị **HUGO ADMIN** (Tổng quan nền tảng, quản lý Box & tạo Serial/Mã kích hoạt một lần, Audit Logs, cảnh báo bảo vệ quyền riêng tư). `vite build` PASS.
- Hoàn thiện Bước 9:
  - `cloud/api/`: Bổ sung xác thực Hugo Box (`X-Box-Serial` + Bearer token hash), `POST /api/v1/box/telemetry`, `GET /api/v1/box/ws` (Durable Object `BoxGateway` WebSocket), xoay vòng token Box (`rotate-token`), và quản lý phiên hỗ trợ kỹ thuật tạm thời theo whitelist scope (`support-sessions`). `vitest` 5/5 PASS.
  - `edge/hugo_server/`: Bổ sung `cloud_link.py` (kết nối outbound telemetry + hàng đợi sự kiện offline SQLite) và `watchdog.py` (tự phục hồi có giới hạn số lần restart). `pytest` 5/5 PASS.
- Hoàn thiện triển khai Cloudflare Free Tier & GitHub Private (Bước 5):
  - D1 `hugo-smart-db`, Workers `https://hugo-smart-api.hugo-smart-api.workers.dev` (`HTTP 200`), Pages `https://hugo-smart-home-ai.pages.dev` (`HTTP 200`) và `https://hugo-smart-admin.pages.dev` (`HTTP 200`).
  - Liên kết & đẩy mã nguồn lên GitHub Private `hugosmarthomeai/HUGO-SMART-HOME-AI`.
- Hoàn thiện lõi Bước 11 & Bước 12 (Unit Verified):
  - `drivers/hugo_drivers/` (`base.py`, `gate_tmt_protocol.py`) và `modules/hugo_modules/` (`digital_twin.py`, `smart_gate.py`, `camera_center.py`).
  - `ai/hugo_ai/` (`provider_gateway.py`, `control_pipeline.py`, `automation_engine.py`).
  - Toàn bộ bộ test Python `edge/tests` + `tests/`: **12/12 PASS**.
- Hoàn thiện Bước 10 & Bộ cài xuất xưởng (`installer/`):
  - Xây dựng `installer/install-hugo-box.sh`, `installer/uninstall-hugo-box.sh`, `installer/ota_verifier.py` (SHA-256 + Ed25519 + rollback tự động, `pytest` 14/14 PASS trên Windows).
  - Khảo sát và cài đặt thực tế lên Hugo Box thử nghiệm #1 (**Samsung SM-A528B**, Android 14, Termux `0.118.3`, Python `3.14.11` `aarch64`): chuyển Edge ASGI sang `Starlette` + `Uvicorn` thuần Python (loại bỏ phụ thuộc biên dịch Rust `pydantic-core` trên Android ARM64); xác minh trực tiếp trên thiết bị thật (`pytest` 5/5 PASS, `/health` & `/api/v1/box/status` HTTP 200, outbound Cloud API HTTP 200, `SHADOW_MODE=true`).
- Hoàn thiện Đợt 1 + Đợt 2 (Mở khóa toàn bộ 6 phân hệ thực tế trên Web V1.0, Cloud API & Hugo Box Edge):
  - **Edge (`edge/hugo_server/`)**: Nén thumbnail 384px (`ffmpeg`), hỗ trợ lệnh từ xa `camera.bind_nvr_batch` (nạp nhanh NVR 1→8 kênh), `camera.remove`, `automation.upsert_rule`, `automation.delete_rule`, lưu lịch sử điện mặt trời `solar_history` chu kỳ 5 phút và đồng bộ `automation_rules` lên telemetry.
  - **Cloud API (`cloud/api/`)**: Bổ sung whitelist lệnh mới, `DELETE /api/v1/homes/:homeId/members/:memberUserId`, `GET /api/v1/homes/:homeId/audit-logs`, và `POST /api/v1/homes/:homeId/ai/ask` (HUGO AI truy vấn trực tiếp dữ liệu thật, cô lập multi-tenant). `vitest` 6/6 PASS.
  - **Web PWA (`apps/web/`)**: Bổ sung 6 phân hệ tương tác thật (`CameraCenterView`, `NetworkDevicesView`, `SolarDetailView`, `HugoAiView`, `AutomationView`, `MembersSupportLogsView`), giữ nguyên bố cục V1.0 Tổng quan. Đã deploy live lên Cloudflare Workers, Cloudflare Pages và `SM-A528B`.
