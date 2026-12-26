# TEST PLAN & ACCEPTANCE CRITERIA — HUGO SMART HOME AI

Phiên bản: `v1.0` | Ngày: `2026-12-26`

---

## 1. Quy tắc kiểm chứng bắt buộc

- Mọi kết quả kiểm thử ghi rõ trạng thái: `PASS` | `FAIL` | `BLOCKED` | `UNVERIFIED` | `NOT_APPLICABLE`.
- Tuyệt đối không báo hoàn thành nếu chỉ tạo giao diện hoặc dữ liệu giả.
- Ưu tiên mô phỏng hoặc môi trường cô lập cho các kịch bản có nguy cơ làm gián đoạn hệ thống thật.

## 2. Các tầng kiểm thử

1. **Unit Tests (Edge Python `pytest` + Cloud Workers `vitest`)**:
   - Auth, hash mật khẩu, chuẩn hóa SĐT E.164, chặn Mock OTP ở Production.
   - RBAC & Multi-tenant isolation (chứng minh User nhà A nhận `403`/`404` khi truy vấn mọi tài nguyên nhà B).
   - Quy trình kích hoạt Box one-time & hết hạn, thu hồi phiên hỗ trợ kỹ thuật.
   - Port toàn bộ 32 kịch bản kiểm thử hành vi từ hệ thống cũ (Digital Twin 10 ca, Gate Auto-Open 10 ca, TV Guardian 12 ca) + 9 ca an toàn `hugo-gate`.
   - AI Tool Registry, Permission Engine, Safety Policy và kịch bản chống Prompt Injection.
2. **Integration & API Contract Tests**:
   - Luồng đăng ký → OTP (dev) → tạo nhà → tạo serial/mã kích hoạt trên Admin → kích hoạt Box → kết nối outbound WS → gửi lệnh đọc/ghi → ghi Audit Log.
3. **UI / PWA & Cross-Device Tests**:
   - Responsive trên iPhone, Android, Tablet, Desktop, Smart TV (Camera Center).
   - Kiểm thử PWA (Manifest, Service Worker, nút Tạo lối tắt trên Android/Windows, hướng dẫn iOS, tự ẩn ở chế độ `standalone`).
   - Dark mode & Light mode, kiểm tra module chưa kích hoạt không hiển thị dữ liệu giả.
4. **Kiểm thử ngôi nhà đầu tiên (20 hạng mục — Giai đoạn 16)**:
   - Thực hiện trên thiết bị Hugo Box thử nghiệm mới hoàn toàn từ trạng thái xuất xưởng; mặc định **Shadow Mode** khi `Hugo Server` cũ còn chạy.
   - Chạy đủ 20 bước từ cài đặt → khảo sát mạng → camera → cổng → điện thoại → PWA đa thiết bị → AI → Google Drive → quản trị từ xa → OTA → backup/restore.
5. **Kiểm thử tình huống sự cố (Chaos / Resilience — Giai đoạn 17)**:
   - Mất Internet, mất điện, reboot Hugo Box, reboot router, mất kết nối camera/AP, AI Provider lỗi, Google Drive đầy, mất kết nối Cloud, cập nhật OTA lỗi (rollback), lỗi SQLite, nhiều người dùng & nhiều hộ gia đình truy cập đồng thời, kiểm thử truy cập chéo dữ liệu.

## 3. Tiêu chí nghiệm thu mục tiêu (Vận hành thử nghiệm 30 ngày)

> Báo cáo định kỳ sau **7, 14, 21 và 30 ngày** (chỉ bắt đầu đếm 30 ngày sau khi các chức năng lõi hoàn thành và được chủ dự án nghiệm thu bước đầu).

| Tiêu chí | Mục tiêu nghiệm thu |
| :--- | :--- |
| Uptime hệ thống lõi | ≥ 99,9% |
| Mở cổng nhầm | 0 lần trong suốt thời gian thử nghiệm |
| Phản hồi lệnh cổng | < 5 giây sau khi xác thực đủ điều kiện (đo riêng thời gian nối Wi-Fi và thời gian cổng mở thật) |
| Xem camera đồng thời | ≥ 8 luồng phụ (substream) nếu phần cứng đáp ứng |
| Tự phục hồi | Thành công với các lỗi dịch vụ có thể phục hồi |
| Cô lập khách hàng | 0 lỗi truy cập chéo trái phép giữa các hộ gia đình |
| Mất Internet | Duy trì các chức năng nội bộ đã cam kết |
| Chi phí | Được đo lường và kiểm soát trong ngân sách đã duyệt |
| Bảo mật | Không còn lỗi nghiêm trọng (Critical/High) chưa xử lý |
