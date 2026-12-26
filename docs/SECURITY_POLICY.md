# SECURITY POLICY — HUGO SMART HOME AI

Phiên bản: `v1.0` | Ngày: `2026-12-26`

---

## 1. Nguyên tắc bảo mật cốt lõi

1. **Cô lập tuyệt đối giữa các hộ gia đình (Multi-tenant Isolation)**:
   - Mọi truy vấn dữ liệu trên Cloud (`D1`) và lệnh chuyển tiếp tới `Hugo Box` phải xác thực `user_id` + quyền thành viên trên `home_id` tại **backend**. Không bao giờ chỉ ẩn trên frontend.
   - `super_admin` quản trị hạ tầng/bản quyền/sức khỏe Box, nhưng **không mặc nhiên** có quyền xem camera, tọa độ thành viên hay điều khiển cổng của khách hàng.
2. **Quản lý danh tính, mật khẩu & OTP**:
   - Mật khẩu hash bằng thuật toán kháng brute-force (PBKDF2-SHA256 ≥ 100.000 vòng trên Cloudflare Workers WebCrypto hoặc Argon2id/scrypt trên Python Edge). Không lưu plain text, không gửi lại mật khẩu cũ qua SMS.
   - OTP lưu dạng hash, có thời hạn (≤ 5 phút), giới hạn số lần nhập sai (≤ 5 lần) và rate limit theo SĐT + IP.
   - **Mock OTP chỉ được chạy khi `APP_ENV=development`**; mã nguồn bắt buộc từ chối khởi động hoặc trả lỗi nếu `OTP_PROVIDER=mock` trong `staging`/`production`.
3. **Bảo vệ kết nối từ xa (Hugo Box ↔ Cloud)**:
   - Hugo Box chủ động mở kết nối **outbound TLS/WSS** ra Cloud; không yêu cầu mở port router.
   - Mỗi Box có `serial` + khóa xác thực riêng sinh ngẫu nhiên (lưu dạng hash trên Cloud), hỗ trợ thu hồi & xoay vòng khóa. Không dùng mật khẩu mặc định chung.
   - Mã kích hoạt QR là **dùng một lần (one-time)** và có thời hạn hết hạn.
   - **Không mở shell từ xa không giới hạn** theo mặc định. Phiên hỗ trợ kỹ thuật (`support_sessions`) chỉ hoạt động khi chủ nhà cấp quyền tạm thời theo phạm vi tác vụ và có thể thu hồi tức thì; mọi hành động đều ghi `audit_logs`.
4. **Bảo vệ secrets & dữ liệu nhạy cảm**:
   - Tuyệt đối không đưa `.env`, API key, token, private key, mật khẩu camera/router, IP/MAC/tọa độ nhà thật vào Git hay log.
   - Token Google Drive OAuth và thông tin xác thực camera/router/cổng lưu cục bộ phải được **mã hóa tại chỗ (encrypted at rest)** với khóa riêng của từng Box.
   - Bộ lọc log (log scrubber) tự động che chuỗi token/Bearer/password trước khi ghi đĩa.

## 2. An toàn điều khiển thiết bị vật lý (Smart Gate & IoT)

- **Smart Gate**:
  - Không bao giờ dùng MAC, IP hoặc RSSI đơn lẻ để mở cổng tự động.
  - Xác thực đa yếu tố thiết bị + kiểm tra trạng thái cổng trực tuyến/không khóa + chống phát lại lệnh (`request_id` duy nhất) + chống kích hoạt lặp (cooldown & latch).
  - Không auto-retry khi mất ACK, không xếp hàng lệnh mở cổng khi mất mạng.
  - Phân biệt minh bạch: `COMMAND_SENT` → `DEVICE_ACK` → `MOVING` → `CONFIRMED_OPEN / CONFIRMED_CLOSED`.
  - Không tự đóng cổng khi thiếu điều kiện an toàn; giữ nguyên hoàn toàn cảm biến vật cản & cơ chế chống kẹt của động cơ cổng.
  - Luôn có nút tắt nhanh chế độ tự động mở và chế độ điều khiển thủ công.
- **Shadow Mode**: Khi thử nghiệm tại ngôi nhà đang chạy `Hugo Server` cũ, hệ thống mới mặc định bật `SHADOW_MODE=true` (chỉ giám sát, không phát lệnh điều khiển vật lý, không gửi cảnh báo trùng lặp) cho tới khi chủ dự án xác nhận bàn giao.

## 3. Kiểm soát hành động AI & Chống Prompt Injection

- Mọi lời gọi công cụ của `HUGO AI CORE` bắt buộc đi qua chuỗi:
  `AI → Tool Registry → Permission Engine → Safety Policy → Device Driver → Result Verification → Audit Log`.
- Mọi tên thiết bị, nội dung log, tiêu đề mạng, dữ liệu từ camera/bên ngoài được đánh dấu là **untrusted data**, không bao giờ được diễn giải thành chỉ thị điều khiển AI.
- **Hành động bị cấm tuyệt đối đối với AI**: tự sửa mã nguồn Production, tự cập nhật firmware router/camera/cổng, thực thi shell tùy ý, vượt qua phân quyền người dùng.
- Không gửi dữ liệu nhạy cảm (ảnh camera, tọa độ, lịch sử ra vào) lên AI Cloud nếu chưa có sự đồng ý của chủ nhà hoặc không thực sự cần thiết.

## 4. Quyền riêng tư & Pháp lý Việt Nam

- Dữ liệu đặc biệt nhạy cảm cần bảo vệ chặt: luồng/ảnh camera, số điện thoại, tọa độ/vị trí, lịch sử ra vào, thói quen sinh hoạt.
- Tuân thủ định hướng bảo vệ dữ liệu cá nhân tại Việt Nam (Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân hiện hành trước khi thương mại hóa):
  - Thu thập sự đồng ý rõ ràng (opt-in) cho chia sẻ vị trí, lưu trữ Google Drive và phân tích AI Cloud.
  - Hỗ trợ thu hồi quyền thiết bị, tắt chia sẻ vị trí, xuất dữ liệu và yêu cầu xóa dữ liệu khi khách hàng ngừng dịch vụ.
- Kiểm tra quy trình **Google OAuth App Verification** (phạm vi `drive.file` tối thiểu, không xin quyền đọc toàn bộ Drive) trước khi mở rộng cho khách hàng thương mại.

## 5. Bảo mật OTA (Cập nhật phần mềm từ xa)

- Gói cập nhật bắt buộc có chữ ký xác thực (Ed25519) và kiểm tra checksum SHA-256.
- Sao lưu cấu hình & DB trước khi cập nhật, kiểm tra tương thích phần cứng, rollout theo nhóm nhỏ (Canary → Staging → Production), health check sau cập nhật và tự động rollback nếu lỗi.
- Tuyệt đối không tự động cập nhật firmware router, camera hoặc thiết bị ngoại vi của khách hàng.
