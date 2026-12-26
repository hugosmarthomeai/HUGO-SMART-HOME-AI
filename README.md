# HUGO SMART HOME AI

**AI-Powered Living** — Nền tảng quản lý và vận hành nhà thông minh tích hợp trí tuệ nhân tạo hướng tới thương mại hóa, phát triển bởi **HUGO CYBERX**.

## Cấu trúc thư mục

```text
HUGO-SMART-HOME-AI/
├── apps/
│   ├── web/               # HUGO SMART HOME AI (React + TS + Vite + PWA + Capacitor-ready)
│   └── admin/             # HUGO ADMIN (Trang quản trị nhà cung cấp)
├── cloud/
│   └── api/               # HUGO CLOUD (Cloudflare Workers + D1 + Durable Objects)
├── edge/
│   └── hugo_server/       # HUGO SERVER chạy trên Hugo Box (Python + FastAPI + SQLite)
├── ai/
│   └── hugo_ai/           # HUGO AI CORE (Hybrid AI Gateway, Tools, Automation, Reports)
├── drivers/
│   └── hugo_drivers/      # Driver thiết bị (Router/AP, Camera ONVIF/RTSP/Dahua, Gate, Solar, TV, AC)
├── modules/
│   └── hugo_modules/      # Các module nghiệp vụ chuẩn hóa theo manifest
├── shared/
│   └── contracts/         # Kiểu dữ liệu, schema, event contracts dùng chung
├── installer/             # Bộ cài đặt Hugo Server (Linux ARM64/x86-64, Termux, rollback)
├── infrastructure/        # Cấu hình Cloudflare, CI/CD, môi trường dev/staging/prod
├── tests/                 # Kiểm thử tích hợp, cô lập multi-tenant, E2E
├── docs/                  # Tài liệu quản lý dự án, kiến trúc, baseline, bảo mật, khảo sát
└── assets/                # Logo, bộ icon PWA, tài nguyên giao diện
```

## Tài liệu cốt lõi

- `docs/PRODUCT_BASELINE.md` — Các quyết định đã chốt của chủ dự án
- `docs/PROJECT_MASTER_PLAN.md` — Kế hoạch tổng thể 17 giai đoạn / 15 bước
- `docs/ARCHITECTURE.md` — Kiến trúc 6 thành phần, luồng dữ liệu, multi-tenant, bảo mật
- `docs/DEVELOPMENT_STATUS.md` — Tiến độ thực tế để tiếp quản xuyên phiên
- `docs/SECURITY_POLICY.md` — Chính sách bảo mật, quyền riêng tư và kiểm soát AI
- `docs/DEVICE_COMPATIBILITY.md` — Ma trận tương thích thiết bị, phần cứng Hugo Box và giấy phép
- `docs/DEPLOYMENT_GUIDE.md` — Hướng dẫn chuẩn bị tài khoản Cloudflare/GitHub và triển khai
- `docs/TEST_PLAN.md` — Kế hoạch kiểm thử và tiêu chí nghiệm thu 30 ngày
- `docs/CHANGELOG.md` — Nhật ký thay đổi
- `docs/survey/LEGACY_HUGO_SERVER_AUDIT.md` — Báo cáo khảo sát và phân loại module từ Hugo Server cũ
