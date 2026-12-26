# PRODUCT BASELINE — HUGO SMART HOME AI

- Trạng thái: **APPROVED (Baseline V1 — theo yêu cầu khởi tạo của chủ dự án ngày 2026-12-26)**
- Quy tắc: Mọi quyết định đã được chủ dự án thống nhất đều ghi nhận tại đây. Tuyệt đối không tự ý thay đổi quyết định đã chốt nếu chưa trình bày lý do, chi phí, ảnh hưởng và được chủ dự án phê duyệt lại.

---

## 1. Thương hiệu & Định vị (Đã chốt)

| Hạng mục | Giá trị đã chốt |
| :--- | :--- |
| Tên chính thức | **HUGO SMART HOME AI** |
| Tên thư mục dự án | `HUGO-SMART-HOME-AI` |
| Đơn vị phát triển | **HUGO CYBERX** |
| Slogan | **AI-Powered Living** |
| Logo | HUGO CORE — ngôi nhà chữ H tích hợp chip AI (`assets/brand/hugo-smart-home-ai-logo.png`) |
| Bảng màu chủ đạo | Xanh navy (`#06142E` / `#0A1F44`), Cyan (`#00D4FF` / `#0EA5E9`), Bạc (`#C8D6E5` / `#E2E8F0`) |
| Ngôn ngữ mặc định | Tiếng Việt (hỗ trợ Dark mode & Light mode) |
| Định vị | Ngôi nhà thông minh vận hành bởi trí tuệ nhân tạo — thương mại hóa đa khách hàng |

## 2. Nguyên tắc triển khai bất biến (Đã chốt)

1. Dự án mới độc lập 100% với `D:\VIET PHAN MEM\Hugo Server`; tuyệt đối không chỉnh sửa/xóa/ghi đè/dùng chung DB, tài khoản hay tiến trình với hệ thống cũ.
2. Không sao chép thông tin xác thực, IP, MAC, tọa độ, token hay dữ liệu nhà hiện tại vào cấu hình xuất xưởng hoặc Git.
3. Dùng tài khoản Gmail, Cloudflare, GitHub Private riêng cho dự án mới.
4. Hugo Box thử nghiệm là một thiết bị mới do chủ dự án cung cấp; khi chạy song song với nhà cũ, hệ thống mới mặc định ở **Shadow Mode (chỉ giám sát)** cho đến khi chủ dự án cho phép chuyển quyền điều khiển vật lý.
5. Không tự ý phát sinh chi phí (dịch vụ trả phí, mua tên miền, SMS OTP trả phí, bật dịch vụ yêu cầu thẻ thanh toán) khi chưa được phê duyệt.
6. Không báo cáo hoàn thành khi mới có giao diện hoặc dữ liệu giả; mọi tính năng phải có bằng chứng kiểm thử thực tế.

## 3. Kiến trúc & Bộ công nghệ (Đã chốt)

- **6 thành phần**: `HUGO SMART HOME AI` (Web/PWA khách hàng), `HUGO ADMIN` (Quản trị nhà cung cấp), `HUGO CLOUD` (Cloudflare Workers + D1 + Durable Objects), `HUGO BOX` (phần cứng độc lập), `HUGO SERVER` (Python + FastAPI + SQLite), `HUGO AI CORE` (Hybrid AI Local + Cloud đa nhà cung cấp).
- **Frontend**: React + TypeScript + Vite + Responsive PWA (tạo lối tắt chuẩn Android/Windows, hướng dẫn iOS theo phiên bản, ẩn nút khi ở chế độ standalone) + Capacitor-ready.
- **Cloud**: Cloudflare Pages (`hugo-smart-home-ai`, `hugo-smart-admin`), Cloudflare Workers (`hugo-smart-api`), Cloudflare D1 (`hugo-smart-db`), Cloudflare Durable Objects (`hugo-smart-gateway`), KV/R2 chỉ tạo khi thực sự cần và được duyệt.
- **Kết nối Box ↔ Cloud**: Outbound TLS/WebSocket từ Hugo Box ra Cloud, không yêu cầu mở port router; duy trì chức năng cục bộ quan trọng khi mất Internet.
- **Video**: `go2rtc` (MIT) chuyển tiếp RTSP/WebRTC/HLS không mã hóa lại; substream khi xem nhiều camera, mainstream khi toàn màn hình; không đẩy video 24/24 qua Workers hay Google Drive.
- **Lưu trữ sự kiện**: Google Drive cá nhân của từng khách hàng qua OAuth (mã hóa token khi lưu), dùng cho ảnh/video sự kiện, báo cáo và bản sao lưu cấu hình mã hóa.
- **Automation**: Automation Engine nội bộ độc lập trên Hugo Box (không nhúng `n8n` do giấy phép SUL; không gọi LLM liên tục khi chạy rule).

## 4. Tài khoản, Phân quyền & An toàn (Đã chốt)

- **Multi-tenant**: Cô lập dữ liệu theo `home_id`, kiểm tra quyền bắt buộc tại backend mọi API.
- **Định danh**: `user_id` nội bộ độc lập với số điện thoại (chuẩn hóa E.164); đăng nhập SĐT + mật khẩu (hash mạnh), hỗ trợ OTP theo kiến trúc provider module (Mock OTP chỉ chạy trong `development`, chặn tuyệt đối ở `production`), Passkey/sinh trắc học về sau.
- **Vai trò**: `super_admin`, `technician`, `home_owner`, `member`, `guest` + phân quyền chi tiết theo thiết bị và hành động. `super_admin` không mặc nhiên có quyền xem camera, vị trí hay điều khiển cổng của khách hàng.
- **Smart Gate**: Không mở cổng chỉ dựa vào MAC/IP/RSSI đơn lẻ; phân biệt rõ `COMMAND_SENT` / `DEVICE_ACK` / `MOVING` / `CONFIRMED_OPEN|CLOSED`; không tự đóng nếu thiếu điều kiện an toàn; giữ nguyên cảm biến vật cản/chống kẹt.
- **Kiểm soát AI**: `AI → Tool Registry → Permission Engine → Safety Policy → Device Driver → Result Verification → Audit Log`. Không cho AI tự sửa code Production, nâng cấp firmware hay chạy shell tùy ý.

## 5. Các điểm mở cần chủ dự án phê duyệt trước khi triển khai pha tương ứng

| Mã | Vấn đề cần duyệt | Trạng thái |
| :--- | :--- | :---: |
| `DEC-01` | Xác nhận tài khoản Gmail, Cloudflare, GitHub Private riêng và tên dự án Pages/Workers khả dụng | Chờ Bước 5 |
| `DEC-02` | Chọn cấu hình thiết bị Hugo Box thử nghiệm mới khi chủ dự án bàn giao | Chờ Bước 10 |
| `DEC-03` | Nhà cung cấp AI Cloud thương mại chính (ví dụ Gemini API / OpenAI-compatible) và hạn mức ngân sách thử nghiệm | Chờ Bước 12 |
| `DEC-04` | Nhà cung cấp OTP thật (SMS/Zalo ZNS) trước khi bật Production thương mại | Chờ trước Go-live |
| `DEC-05` | Chuyển từ Shadow Mode sang điều khiển thiết bị vật lý thật tại ngôi nhà đầu tiên | Chờ Bước 14 |
