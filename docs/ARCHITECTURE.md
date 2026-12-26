# ARCHITECTURE — HUGO SMART HOME AI

Phiên bản: `v1.0` | Ngày: `2026-12-26`

---

## 1. Kiến trúc tổng thể 6 thành phần

```mermaid
flowchart LR
    subgraph Clients["Thiết bị người dùng"]
        WEB["HUGO SMART HOME AI\n(React + TS + Vite + PWA)\nCloudflare Pages"]
        ADM["HUGO ADMIN\n(React + TS + Vite)\nCloudflare Pages"]
    end

    subgraph Cloud["HUGO CLOUD (Cloudflare)"]
        API["hugo-smart-api\n(Cloudflare Workers)\nAuth, RBAC, Multi-tenant, OTA"]
        D1[("hugo-smart-db\n(Cloudflare D1)\nUsers, Homes, Boxes, Audit")]
        GW["hugo-smart-gateway\n(Durable Objects SQLite)\nBox WS Hub & Command Relay"]
        AI_C["AI Cloud Providers\n(Gemini / OpenAI-compatible)"]
    end

    subgraph Home["Mạng gia đình (Không mở port router)"]
        subgraph Box["HUGO BOX (Linux ARM64/x86-64 / Android Termux)"]
            EDGE["HUGO SERVER\n(Python FastAPI + SQLite)\nEvent Engine, Automation, Drivers"]
            AI_L["HUGO AI CORE (Local)\nTool Registry, Safety Policy,\nSelf-Heal, Anomaly"]
            RTC["go2rtc (MIT)\nRTSP/WebRTC/MSE Passthrough"]
        end
        DEV["Thiết bị LAN\nRouter/AP, Camera, Cổng,\nAC, TV, Inverter, Cảm biến"]
        GDRV["Google Drive khách hàng\n(OAuth riêng, mã hóa token)"]
    end

    WEB -- "HTTPS + WS/SSE" --> API
    ADM -- "HTTPS" --> API
    API --> D1
    API <--> GW
    API <--> AI_C
    EDGE -- "Outbound WSS (mTLS/Token)" --> GW
    EDGE <--> AI_L
    EDGE <--> RTC
    EDGE <--> DEV
    RTC -- "RTSP Sub/Mainstream" --> DEV
    EDGE -- "Event Clips / Snapshots / Encrypted Backup" --> GDRV
```

---

## 2. Phân tách trách nhiệm theo lớp

### 2.1 `HUGO SMART HOME AI` (`apps/web`) & `HUGO ADMIN` (`apps/admin`)
- React 19 + TypeScript + Vite; thiết kế nhẹ, Dark/Light mode, bảng màu Navy / Cyan / Bạc, logo HUGO CORE.
- `apps/web` là **PWA hoàn chỉnh** (Web App Manifest, Service Worker, maskable icons, nút **Tạo lối tắt** thông minh theo OS, ẩn khi chạy `standalone`) và sẵn sàng đóng gói Capacitor cho iOS/Android.
- Không chứa logic phân quyền thay thế backend; mọi dữ liệu đều qua API xác thực theo `home_id`.

### 2.2 `HUGO CLOUD` (`cloud/api`)
- **Cloudflare Workers** (`hugo-smart-api`): REST API cho đăng ký/đăng nhập (SĐT E.164 + mật khẩu + OTP module), quản lý phiên, multi-tenant Homes/Members/RBAC, Box Provisioning & Activation (mã kích hoạt one-time có hạn), Support Sessions (quyền hỗ trợ kỹ thuật tạm thời), Module Entitlements, OTA Release metadata, AI Budget & Usage, Audit Logs.
- **Cloudflare D1** (`hugo-smart-db`): Cơ sở dữ liệu quan hệ SQLite serverless cho toàn bộ dữ liệu quản trị & multi-tenant.
- **Cloudflare Durable Objects (SQLite)** (`hugo-smart-gateway`): Mỗi Hugo Box kết nối outbound WebSocket (`WSS`) duy trì phiên bền vững tới 1 Durable Object theo `box_id`, loại bỏ hoàn toàn nhu cầu mở port router hay dùng `trycloudflare.com` Quick Tunnel.
- **Cloudflare KV / R2**: Chỉ kích hoạt khi thực sự cần (hạn chế ghi KV 1.000 writes/ngày ở free tier; R2 yêu cầu thẻ thanh toán → chưa bật khi chưa có duyệt).

### 2.3 `HUGO SERVER` trên `HUGO BOX` (`edge/hugo_server`)
- **Python 3.12+ + FastAPI + SQLite (WAL)** chạy độc lập phần cứng (Linux ARM64, x86-64, TV Box, Mini PC, Android/Termux).
- **Trạng thái xuất xưởng sạch**: Không chứa IP/MAC/tọa độ/mật khẩu nhà cũ; sinh định danh & khóa riêng khi cài đặt.
- **Hoạt động khi mất Internet (Offline-first)**:
  - Network Monitor, Camera cục bộ (`go2rtc`), Smart Gate nội bộ, Automation Engine cục bộ, AI Local (phát hiện bất thường, tự phục hồi giới hạn) vẫn tiếp tục vận hành.
  - Hàng đợi sự kiện (`offline_event_queue`) và hàng đợi upload Google Drive (`gdrive_upload_queue`) tự đồng bộ lại khi có mạng.
- **Watchdog & Self-Healing**: Kiểm tra sức khỏe định kỳ, tự kết nối lại Cloud (exponential backoff), giới hạn số lần restart, xoay vòng log, kiểm tra toàn vẹn SQLite (`PRAGMA integrity_check`), sao lưu nhất quán (`sqlite3 .backup`).

### 2.4 `HUGO AI CORE` (`ai/hugo_ai`)
- **Hybrid AI**:
  - *AI Local*: Xử lý sự kiện, phát hiện bất thường, thực thi quy tắc tự động hóa (không gọi LLM liên tục), giám sát sức khỏe & tự phục hồi dịch vụ trong whitelist.
  - *AI Cloud* (qua **AI Provider Gateway**): Hội thoại trợ lý từng nhà, chẩn đoán sự cố đa nguồn, AI Auto Setup cho kỹ thuật viên, AI Automation Builder (tiếng Việt → JSON rule có xem trước & xác nhận), AI Daily Report.
- **Đường ống kiểm soát hành động AI (Bắt buộc)**:
  ```text
  AI Model → Tool Registry → Permission Engine → Safety Policy → Device Driver → Result Verification → Audit Log
  ```
  - Dữ liệu từ log, tên thiết bị, camera, mạng luôn được gắn nhãn **untrusted data** (chống prompt injection).
  - Phân cấp 5 mức: `READ_ONLY` → `SUGGEST` → `AUTO_LOW_RISK` (đã cấp quyền) → `CONFIRM_REQUIRED` → `FORBIDDEN` (cấm sửa code Production, flash firmware, chạy shell tùy ý).

### 2.5 Hệ thống Drivers & Modules (`drivers/`, `modules/`)
- **Drivers** chuẩn hóa theo interface trừu tượng:
  - `network`: VNPT QCMAP/GW240 (tái chuẩn hóa), SNMPv3 read-only, ARP/ICMP/mDNS/SSDP, sẵn sàng thêm OpenWrt/UniFi/Omada.
  - `camera`: ONVIF, RTSP, Dahua HTTP Digest CGI (bao gồm lắng nghe sự kiện SMD/IVS), Hikvision ISAPI, quản lý `go2rtc` qua REST API.
  - `gate`: TMT Chow (tái sử dụng `protocol.py` + chuẩn hóa MQTT/Local), sẵn sàng thêm driver relay/MQTT chuẩn mở.
  - `energy`: Solarman V5 / Deye Modbus `0x03` chỉ đọc.
  - `tv`: Samsung Tizen WS/DLNA (chuẩn hóa từ `tv-guardian`), sẵn sàng thêm Android TV / LG.
  - `ac` / `light` / `garden`: Kiến trúc manifest sẵn sàng, chỉ kích hoạt khi có thiết bị thật kiểm thử.
- **Modules**: Mỗi module khai báo `manifest.json` gồm `id`, `version`, `required_capabilities`, `entitlement_key`, `permissions`, `shadow_mode_supported`.

---

## 3. Thiết kế cơ sở dữ liệu Multi-tenant (Cloud D1 — Lược đồ cốt lõi)

Mọi bảng thuộc phạm vi hộ gia đình đều mang khóa `home_id` và được kiểm tra quyền ở middleware backend trước khi truy vấn:

- `users`: `id` (UUIDv7, độc lập SĐT), `phone_e164` (UNIQUE), `password_hash`, `display_name`, `platform_role` (`user` | `technician` | `super_admin`), `status`, `created_at`, `updated_at`.
- `user_sessions`: `id`, `user_id`, `refresh_token_hash`, `device_label`, `ip_hash`, `expires_at`, `revoked_at`.
- `otp_challenges`: `id`, `phone_e164`, `purpose`, `code_hash`, `attempts`, `expires_at`, `consumed_at`.
- `homes`: `id`, `name`, `timezone`, `address_label`, `status`, `created_at`.
- `home_members`: `home_id`, `user_id`, `role` (`home_owner` | `member` | `guest`), `device_permissions_json`, `expires_at`, `status`.
- `boxes`: `id`, `serial` (UNIQUE), `home_id` (NULL khi xuất xưởng), `auth_token_hash`, `hardware_type`, `os_info`, `firmware_version`, `status`, `shadow_mode`, `last_seen_at`, `telemetry_json`.
- `box_activations`: `id`, `box_id`, `activation_code_hash` (one-time), `target_phone_e164`, `expires_at`, `used_at`, `used_by_user_id`.
- `support_sessions`: `id`, `home_id`, `box_id`, `technician_user_id`, `granted_by_user_id`, `scopes_json`, `expires_at`, `revoked_at`.
- `home_entitlements`: `id`, `home_id`, `module_key`, `plan_type` (`free` | `one_time` | `subscription`), `status`, `valid_until`.
- `ota_releases` & `ota_rollouts`: quản lý phiên bản, chữ ký, checksum SHA-256, nhóm rollout thử nghiệm (canary) và rollback.
- `audit_logs`: `id`, `actor_user_id`, `home_id`, `box_id`, `action`, `resource`, `result`, `meta_json`, `created_at`.
- `ai_usage_daily`: `home_id`, `date_utc`, `provider`, `model`, `prompt_tokens`, `completion_tokens`, `estimated_cost_usd`.

---

## 4. Kiến trúc Video & Lưu trữ sự kiện

- **LAN / Smart TV**: Trình duyệt kết nối trực tiếp tới `go2rtc` trên Hugo Box qua WebSocket MSE / WebRTC (không transcode), hỗ trợ lưới 1 / 4 / 8-9 / 16 camera bằng **substream**, tự chuyển **mainstream** khi mở toàn màn hình.
- **Từ xa (Remote)**: Không đẩy luồng video 24/24 qua Cloudflare Workers hay Google Drive. Luồng từ xa chỉ mở theo yêu cầu (on-demand) qua WebRTC/TURN hoặc kênh relay phù hợp được đánh giá riêng về độ trễ, NAT và điều khoản dịch vụ.
- **Google Drive**: Khách hàng tự kết nối OAuth; Edge chỉ tải lên ảnh cảnh báo, clip sự kiện ngắn, báo cáo và bản sao lưu cấu hình mã hóa; có hàng đợi retry, kiểm tra hạn mức và tự dọn file hết hạn.
