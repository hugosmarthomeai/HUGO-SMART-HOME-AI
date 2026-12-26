# DEPLOYMENT GUIDE — HUGO SMART HOME AI (BƯỚC 5 & HẠ TẦNG CLOUD)

Phiên bản: `v1.0` | Ngày: `2026-12-26`

Tài liệu này hướng dẫn chủ dự án chuẩn bị tài khoản độc lập cho **Bước 5** và thiết lập hạ tầng **HUGO CLOUD** (Giai đoạn 02) theo nguyên tắc **chỉ tạo tài nguyên thực sự cần, ưu tiên gói miễn phí, không tự ý phát sinh chi phí**.

---

## 1. Kiểm tra hạn mức miễn phí Cloudflare hiện hành (đã xác minh 2026)

| Dịch vụ Cloudflare | Tên tài nguyên dự kiến | Hạn mức Free Tier | Lưu ý chi phí & vận hành |
| :--- | :--- | :--- | :--- |
| **Cloudflare Pages** | `hugo-smart-home-ai` (`hugo-smart-home-ai.pages.dev`)<br>`hugo-smart-admin` (`hugo-smart-admin.pages.dev`) | Unlimited sites & bandwidth, 500 builds/tháng | Miễn phí, gắn custom domain sau không cần viết lại app |
| **Cloudflare Workers** | `hugo-smart-api` | 100.000 requests/ngày, 10ms CPU/request | Miễn phí; theo dõi số request/ngày |
| **Cloudflare D1** | `hugo-smart-db` | 5 GB tổng (tối đa 500 MB/DB), 5 triệu rows read/ngày, 100.000 rows write/ngày | Miễn phí; vượt hạn mức sẽ báo lỗi thay vì tự trừ tiền |
| **Durable Objects (SQLite)** | `hugo-smart-gateway` | 100.000 requests/ngày, 13.000 GB-s/ngày, 5 GB lưu trữ | Đã mở trên Free Plan (SQLite backend) — dùng làm Box WS Hub |
| **Workers KV** | `hugo-smart-kv` *(chỉ tạo khi thực sự cần)* | 100.000 reads/ngày, **chỉ 1.000 writes/ngày** | Chưa cần tạo ở GĐ đầu (tránh chạm giới hạn 1.000 writes/ngày) |
| **Cloudflare R2** | `hugo-smart-storage` *(chưa tạo ở GĐ đầu)* | 10 GB/tháng, 0 phí egress | **Yêu cầu gắn thẻ thanh toán để kích hoạt** → chỉ bật khi chủ dự án phê duyệt |

---

## 2. Danh mục tài khoản & tài nguyên riêng đã cấu hình (KHÔNG chứa mật khẩu/secrets)

| Dịch vụ | Tài khoản / Định danh | Trạng thái |
| :--- | :--- | :---: |
| **Gmail quản trị dự án** | `lietkim2017@gmail.com` | Đã tạo |
| **GitHub Private Repo** | `https://github.com/hugosmarthomeai/HUGO-SMART-HOME-AI` | Đã cấu hình `origin` |
| **Cloudflare Free Plan** | `lietkim2017@gmail.com` (Account ID: `2a6d5b791936ee0ea391e6bfb089ac6d`) | Đã đăng nhập OAuth (`wrangler`) |
| **Cloudflare D1 (`hugo-smart-db`)** | `2b15380f-23c4-4312-8cdb-c7e2db8a2f7f` (APAC, `0001_init.sql`) | Đã triển khai |
| **Cloudflare Workers (`hugo-smart-api`)** | `https://hugo-smart-api.hugo-smart-api.workers.dev` (+ Durable Object `BoxGateway`) | Đã triển khai |
| **Cloudflare Pages (Khách hàng PWA)** | `https://hugo-smart-home-ai.pages.dev` | Đã triển khai |
| **Cloudflare Pages (`HUGO ADMIN`)** | `https://hugo-smart-admin.pages.dev` | Đã triển khai |

> [!CAUTION]
> Không dùng chung tài khoản Cloudflare hay repository GitHub với dự án `Hugo Server` hoặc `hugocyberx.pages.dev` hiện tại. Không bao giờ lưu mật khẩu hay API Token vào tài liệu hoặc Git.

### Bước 5.1 — Tài khoản Gmail riêng cho dự án (nếu chưa có)
1. Tạo 1 tài khoản Gmail riêng cho dự án thương mại (ví dụ: `hugosmarthomeai@gmail.com` hoặc email doanh nghiệp của HUGO CYBERX).
2. Bật **Xác minh 2 bước (2FA)** ngay sau khi tạo.
3. Tài khoản này sẽ dùng làm tài khoản quản trị gốc cho GitHub, Cloudflare và Google Cloud Console (cho Google Drive OAuth sau này).

### Bước 5.2 — Tài khoản GitHub & Repository Private riêng
1. Đăng nhập/tạo tài khoản GitHub bằng email riêng ở Bước 5.1 và bật 2FA.
2. Tạo 1 repository **Private** mới:
   - Tên: `HUGO-SMART-HOME-AI`
   - Visibility: **Private**
   - Không chọn khởi tạo README / `.gitignore` (vì dự án local đã khởi tạo sẵn Git).
3. Sau khi tạo xong, chỉ cần cung cấp URL repository (ví dụ `https://github.com/<org-or-user>/HUGO-SMART-HOME-AI.git`) hoặc đăng nhập Git Credential Manager trực tiếp trên máy tính Windows.

### Bước 5.3 — Tài khoản Cloudflare riêng (Gói Free)
1. Đăng ký tài khoản Cloudflare mới tại `https://dash.cloudflare.com/sign-up` bằng email riêng ở Bước 5.1, bật 2FA.
2. **Không cần nhập thẻ tín dụng** ở giai đoạn đầu (Pages, Workers, D1, Durable Objects SQLite đều dùng được trên Free Plan).
3. Khi cần deploy từ máy cục bộ, chạy `npx wrangler login` trực tiếp trên trình duyệt của chủ dự án (OAuth an toàn, không cần dán Global API Key).
4. Kiểm tra tính khả dụng của tên dự án:
   - Pages khách hàng: `hugo-smart-home-ai` → `https://hugo-smart-home-ai.pages.dev`
   - Pages quản trị: `hugo-smart-admin` → `https://hugo-smart-admin.pages.dev`
   - Worker API: `hugo-smart-api`
   - D1 Database: `hugo-smart-db`

---

## 3. Phân tách môi trường & Quy trình Rollback

| Môi trường | Mục đích | D1 Database | OTP Provider | Deploy |
| :--- | :--- | :--- | :--- | :--- |
| **Development** | Phát triển & chạy test cục bộ (`wrangler dev` + `uvicorn`) | D1 local (`.wrangler/`) | `mock` (chỉ dev) | Local |
| **Staging** | Kiểm thử tích hợp trên Cloud trước khi phát hành | `hugo-smart-db-staging` | Tắt `mock` | Branch `staging` |
| **Production** | Khách hàng & ngôi nhà thử nghiệm 30 ngày | `hugo-smart-db` | Provider thật được duyệt | Tag phát hành `vX.Y.Z` (có phê duyệt) |

- **Custom domain sau này**: Toàn bộ Frontend đọc `VITE_API_BASE_URL` qua biến môi trường, Cloud đọc `ALLOWED_ORIGINS` qua biến môi trường; gắn tên miền riêng chỉ cần trỏ DNS + cập nhật biến môi trường, không phải viết lại ứng dụng hay di chuyển D1.
- **Rollback**: Cloudflare Workers & Pages hỗ trợ rollback tức thì về deployment ID trước đó (`wrangler rollback`); mọi migration D1 đều có file SQL đặt số thứ tự (`0001_init.sql`, ...) và kiểm tra trên bản sao trước khi chạy Production.
