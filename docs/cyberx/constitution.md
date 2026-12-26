# PROJECT CONSTITUTION — HUGO SMART HOME AI

- Status: **APPROVED (kế thừa từ yêu cầu dự án V1 và CyberX Superpowers v1.4)**
- Version / Date: `v1.0` / `2026-12-26`
- Project path: `D:\VIET PHAN MEM\HUGO SMART HOME AI\HUGO-SMART-HOME-AI`
- Source of authority:
  - Luật mẹ: `D:\VIET PHAN MEM\HUGO SMART HOME AI\TAI_LIEU\CyberX-Superpowers-v1.4\CyberX-Superpowers\rule.md`
  - Hồ sơ dự án: `CYBERX_PROJECT_PROFILE.md`
  - Baseline sản phẩm: `docs/PRODUCT_BASELINE.md`
- Approved by / evidence: Chỉ thị khởi tạo dự án "PHÁT TRIỂN HUGO SMART HOME AI V1" của chủ dự án (`2026-12-26`).

## 1. Mục đích và giới hạn

Xây dựng hoàn chỉnh nền tảng quản lý & vận hành nhà thông minh tích hợp AI hướng thương mại hóa đa hộ gia đình (**HUGO SMART HOME AI**). Không làm bản demo dữ liệu giả; ưu tiên ổn định, an toàn vật lý, bảo mật đa khách hàng và khả năng nhân bản/cài đặt từ xa.

## 2. Baseline đã chốt

Xem đầy đủ tại `docs/PRODUCT_BASELINE.md` (chốt ngày `2026-12-26`). Mọi thay đổi kiến trúc lõi, chi phí, bảng màu/logo, hoặc mô hình bảo mật phải được trình bày rõ tác động và phê duyệt riêng trước khi cập nhật baseline.

## 3. Nguyên tắc kiến trúc & ranh giới không được sửa

- Tuyệt đối không chạm vào `D:\VIET PHAN MEM\Hugo Server` (chỉ đọc để khảo sát).
- Giữ nguyên cấu trúc 6 thành phần (`HUGO SMART HOME AI`, `HUGO ADMIN`, `HUGO CLOUD`, `HUGO BOX`, `HUGO SERVER`, `HUGO AI CORE`).
- Kiến trúc driver/module rời rạc, không phụ thuộc cứng vào một hãng thiết bị (VNPT, Dahua, TMT, Samsung...) hay một loại phần cứng Hugo Box duy nhất.
- Mọi lưu trữ phát sinh (`node_modules`, `.venv`, database, logs, build) nằm trong `D:\VIET PHAN MEM\HUGO SMART HOME AI\HUGO-SMART-HOME-AI`.

## 4. Nguyên tắc dữ liệu & bảo mật

- Cô lập tuyệt đối dữ liệu giữa các hộ gia đình (`home_id`) tại tầng backend và database.
- Không commit secrets, không log secrets, không lưu mật khẩu dạng plain text (dùng PBKDF2/scrypt/Argon2id), không lưu OAuth token dạng plain text.
- Không cho phép OTP giả lập chạy trong môi trường `production`.
- Không cung cấp shell từ xa không giới hạn trên Hugo Box; hỗ trợ kỹ thuật phải có phiên được khách hàng cấp quyền tạm thời và ghi audit log.
- Bảo vệ an toàn vật lý cho cổng, điều hòa và thiết bị điện: mặc định Shadow Mode khi thử nghiệm song song; mọi lệnh điều khiển AI phải qua `Tool Registry → Permission Engine → Safety Policy → Driver → Result Verification → Audit Log`.

## 5. UI/UX và khả năng tương thích

- Tuân thủ phong cách công nghệ cao cấp, màu navy / cyan / bạc, logo HUGO CORE đã cung cấp.
- Tiếng Việt mặc định, hỗ trợ Dark/Light mode, Responsive thực sự (iPhone, Android, Tablet, Desktop, Smart TV cho Camera Center), hiệu năng nhẹ cho thiết bị cấu hình thấp.
- Các module chưa kích hoạt hiển thị trạng thái rõ ràng, không hiển thị dữ liệu giả.

## 6. Quy tắc phụ thuộc, giấy phép & chi phí

- Không nhúng phần mềm có giấy phép cấm thương mại hóa (`n8n` SUL, `nmap` NPSL, skill pack không rõ bản quyền, thư viện độc quyền chưa được cấp phép).
- Không tự đăng ký dịch vụ trả phí, mua tên miền hay bật dịch vụ yêu cầu thẻ thanh toán (như Cloudflare R2) khi chưa được chủ dự án duyệt.

## 7. Quality gates & tiêu chí phát hành

- Phân biệt rõ trạng thái `PASS`, `FAIL`, `BLOCKED`, `UNVERIFIED`, `NOT_APPLICABLE`.
- Không báo hoàn thành nếu chưa chạy lệnh kiểm thử/build thực tế và xác nhận kết quả.
- Trước nghiệm thu thương mại: hoàn tất kiểm thử ngôi nhà đầu tiên (Bước 14) và vận hành thử nghiệm 30 ngày đạt tiêu chí trong `docs/TEST_PLAN.md`.

## 8. Quyền phê duyệt & quy trình sửa hiến pháp

Chủ dự án giữ quyền phê duyệt cuối cùng cho mọi thay đổi baseline, chi phí, bảo mật, phân quyền và chuyển quyền điều khiển thiết bị vật lý. Mọi đề xuất sửa hiến pháp phải ghi rõ diff và tác động trước khi áp dụng.
