# DEVELOPMENT STATUS — HUGO SMART HOME AI

Cập nhật lần cuối: `2026-12-26`

## 1. Tổng quan tiến độ 15 Bước

| Bước | Nội dung | Trạng thái | Bằng chứng / Ghi chú |
| :---: | :--- | :---: | :--- |
| **1** | Khảo sát dự án `Hugo Server` cũ (chỉ đọc) | **DONE** | Hoàn thành khảo sát toàn bộ Dashboard Node.js, Python `hugo-gate`, `hugo-netmon`, `scripts`, `configs`, `OPENCLAW`. Dự án cũ nguyên vẹn 100%. |
| **2** | Phân loại module tái sử dụng & rà soát giấy phép | **DONE** | Lập đầy đủ tại `docs/survey/LEGACY_HUGO_SERVER_AUDIT.md` & `docs/DEVICE_COMPATIBILITY.md`. |
| **3** | Tạo dự án mới `HUGO-SMART-HOME-AI` độc lập | **DONE** | Đã khởi tạo cây thư mục 12 nhóm trên ổ D, `git init -b main`, nạp logo HUGO CORE, thiết lập CyberX Superpowers v1.4 (`CYBERX_PROJECT_RULES.md`, `CYBERX_PROJECT_PROFILE.md`, `AGENTS.md`). |
| **4** | Bộ tài liệu kiến trúc, baseline, kế hoạch, bảo mật, triển khai, test | **DONE** | Hoàn tất đủ 9 tài liệu cốt lõi + Hiến pháp CyberX + Báo cáo khảo sát. |
| **5** | Tài khoản Cloudflare Free & GitHub Private riêng + Deploy hạ tầng Cloud | **DONE (Cloud Live)** | Đã cấu hình Git remote `https://github.com/hugosmarthomeai/HUGO-SMART-HOME-AI.git`; đã tạo & triển khai D1 `hugo-smart-db` (APAC), Workers `https://hugo-smart-api.hugo-smart-api.workers.dev`, Pages `https://hugo-smart-home-ai.pages.dev` & `https://hugo-smart-admin.pages.dev` (chi phí 0 đ). |
| **6** | Khởi tạo mã nguồn, database, Cloud API & môi trường phát triển | **DONE (Local Verified)** | Khởi tạo `cloud/api` (Hono + Wrangler + Durable Objects `BoxGateway` + D1 schema 13 bảng `0001_init.sql`) và `edge/hugo_server` (FastAPI + SQLite WAL + `.venv` trên ổ D). |
| **7** | Giao diện `HUGO SMART HOME AI` (PWA) & `HUGO ADMIN` | **DONE (Build Verified)** | Đã dựng `apps/web` (React 19 + TS + Vite + PWA + 5 icon chuẩn từ logo HUGO CORE + 19 module menu + nút Tạo lối tắt Android/Windows/iOS + Dark/Light + Chế độ nhẹ) và `apps/admin` (Console quản trị + tạo Serial/Mã kích hoạt 1 lần + Audit log + Privacy guard). `vite build` PASS cả 2 app (~79 KB / ~75 KB gzip). |
| **8** | Tài khoản (SĐT + OTP module), RBAC & Cô lập Multi-tenant | **DONE (Test Verified)** | Hoàn thiện API Auth (`otp/request`, `register`, `login`, `reset-password`, `me`, `logout-others`), PBKDF2-SHA256, JWT HS256, Homes/Members/RBAC, Box one-time activation. Vitest trên SQLite thật (4/4 PASS) chứng minh chặn truy cập chéo hộ gia đình (403), chặn `super_admin` vào nhà riêng (403), chặn Mock OTP ngoài dev, chặn dùng lại mã kích hoạt. |
| **9** | Kết nối Box outbound, xoay vòng khóa, telemetry & phiên hỗ trợ tạm thời | **DONE (Test Verified)** | Hoàn thiện `POST /api/v1/box/telemetry`, `GET /api/v1/box/ws` (Durable Object `BoxGateway`), `POST /api/v1/admin/boxes/:boxId/rotate-token`, `GET/POST/DELETE /api/v1/homes/:homeId/support-sessions` (chặn scope shell tùy ý) và phía Edge `cloud_link.py` (hàng đợi offline) + `watchdog.py` (giới hạn restart). `vitest` 5/5 PASS, `pytest` 5/5 PASS. |
| **10–15** | Tiếp nhận & khảo sát Hugo Box thật, Network/Camera/Gate, AI Core, Module mở rộng, Test & 30 ngày | **NEXT** | Chờ chủ dự án đăng nhập OAuth Cloudflare (`wrangler login`) & cung cấp URL repo GitHub Private để kết nối Bước 5, đồng thời có thể chuyển tiếp Bước 11–12 cục bộ hoặc Bước 10 khi có thiết bị Box mới. |

## 2. Môi trường máy phát triển đã xác minh (`2026-12-26`)

- OS: Windows, PowerShell 5.1 (lưu ý `npm.ps1` bị chặn ExecutionPolicy → dùng `npm.cmd` / `npx.cmd`).
- Node.js: `v26.15.0` | npm: `11.21.3`
- Python: `3.12.10` (`pip 25.0.1`, chưa cài `fastapi` global → tạo `.venv` riêng trong dự án trên ổ D).
- Git: `2.56.1.windows.2`
- Ổ đĩa `D:\`: ~7,6 TB trống.

## 3. Quyết định đang chờ chủ dự án

1. **Bước 5 (`DEC-01`)**: Chuẩn bị tài khoản Gmail, GitHub Private (`HUGO-SMART-HOME-AI`), và Cloudflare Free Plan riêng theo `docs/DEPLOYMENT_GUIDE.md`.
2. **Bước 6–8**: Đề xuất bắt đầu ngay Bước 6 cục bộ (khởi tạo `cloud/api` Workers + D1 schema + `edge/hugo_server` FastAPI + SQLite + `apps/web` + `apps/admin` + test tự động) để không mất thời gian chờ tài khoản.
