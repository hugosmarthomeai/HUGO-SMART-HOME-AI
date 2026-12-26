# PROJECT MASTER PLAN — HUGO SMART HOME AI V1

- Ngày lập: `2026-12-26`
- Chế độ CyberX: **FULL** (dự án thương mại mới, đa khách hàng, an toàn vật lý & bảo mật cao)
- Nguyên tắc: Hoàn thành từng giai đoạn, kiểm thử thực tế có bằng chứng và sửa lỗi dứt điểm trước khi chuyển tiếp.

---

## Lộ trình 15 Bước thực thi (ánh xạ 17 Giai đoạn)

| Bước | Giai đoạn tương ứng | Nội dung cốt lõi | Tiêu chí hoàn thành (Definition of Done) |
| :---: | :--- | :--- | :--- |
| **1** | GĐ 01 | Khảo sát toàn bộ dự án `Hugo Server` cũ (chỉ đọc) | Có báo cáo kiểm kê đủ 16 hạng mục trong `docs/survey/LEGACY_HUGO_SERVER_AUDIT.md`, không đụng file cũ |
| **2** | GĐ 01 | Phân loại tái sử dụng & kiểm tra giấy phép bên thứ ba | Ma trận `REUSE_DIRECT / NEEDS_NORMALIZATION / REDESIGN / DROP` + bảng giấy phép hoàn tất |
| **3** | GĐ 01 | Tạo dự án mới `HUGO-SMART-HOME-AI` độc lập & Git | Cây thư mục 12 nhóm + Git repo + CyberX v1.4 rules/profile + `.gitignore` + `.env.example` |
| **4** | GĐ 01 | Bộ tài liệu kiến trúc, baseline, bảo mật, triển khai, test | Đủ 9 tài liệu quản lý dự án + Hiến pháp CyberX + Báo cáo khảo sát |
| **5** | GĐ 02 | Hướng dẫn chuẩn bị tài khoản Gmail, Cloudflare, GitHub riêng | Chủ dự án xác nhận tài khoản & tài nguyên khởi tạo theo nhu cầu thực tế (`DEPLOYMENT_GUIDE.md`) |
| **6** | GĐ 02, 06 | Khởi tạo mã nguồn Cloud API (Workers + D1), Edge Server (FastAPI + SQLite), môi trường dev & test tự động | `wrangler` local + D1 migration + FastAPI local + pytest/vitest chạy xanh |
| **7** | GĐ 03, 05 | Xây dựng giao diện `HUGO SMART HOME AI` (PWA) & `HUGO ADMIN` | Đúng thương hiệu Navy/Cyan/Bạc, logo HUGO CORE, Dark/Light, nút Tạo lối tắt PWA, không dùng dữ liệu giả cho module chưa bật |
| **8** | GĐ 04 | Hoàn thiện tài khoản (SĐT + OTP module), phiên đăng nhập, phân quyền RBAC & cô lập Multi-tenant | Kiểm thử tự động chứng minh không có truy cập chéo giữa 2 hộ gia đình; chặn Mock OTP ở Production |
| **9** | GĐ 05, 07 | Quy trình tạo serial, mã kích hoạt QR one-time, đăng ký/kết nối Box outbound & phiên hỗ trợ kỹ thuật tạm thời | Luồng kích hoạt 17 bước chạy thông suốt với Box mô phỏng + audit log đầy đủ |
| **10** | GĐ 06 | Tiếp nhận thiết bị Hugo Box thử nghiệm mới, khảo sát phần cứng & cài đặt trạng thái xuất xưởng | Báo cáo phần cứng thực tế + bộ cài tự động + health check + watchdog hoạt động |
| **11** | GĐ 08, 09, 10, 11 | Tích hợp Network Discovery/Monitor, Camera AI & Camera Center (`go2rtc`), Google Drive Event Storage, Smart Gate (Shadow Mode trước), Hugo Connect | Kiểm thử thực tế trên mạng thật ở Shadow Mode; đo độ trễ mở cổng & số luồng camera |
| **12** | GĐ 12 | Tích hợp `HUGO AI CORE` (Hybrid AI, Provider Gateway, Tool Registry, Assistant, Auto Setup, Self-Healing giới hạn, Automation Builder, Daily Report) | Kiểm thử AI truy vấn dữ liệu thật (không bịa), kiểm soát phân quyền & chống prompt injection |
| **13** | GĐ 13 | Hoàn thiện các module mở rộng (Smart AC, TV Manager, Smart Energy, Smart Light/Garden) theo thiết bị thực tế | Kích hoạt đúng module có thiết bị kiểm thử; module chưa có giữ trạng thái rõ ràng |
| **14** | GĐ 14, 15, 16 | Kiểm thử toàn diện bảo mật, OTA (chữ ký/checksum/rollback) & kiểm thử ngôi nhà đầu tiên (20 hạng mục) | Hoàn thành 20/20 hạng mục kiểm thử; chỉ chuyển quyền điều khiển vật lý khi chủ dự án duyệt |
| **15** | GĐ 17 | Vận hành thử nghiệm 30 ngày, báo cáo mốc 7/14/21/30 ngày & đánh giá cấu hình phần cứng thương mại | Đạt bảng tiêu chí nghiệm thu mục tiêu trong `docs/TEST_PLAN.md` |
