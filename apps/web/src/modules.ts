export interface HugoModuleDef {
  key: string;
  label: string;
  group: 'core' | 'devices' | 'system';
  description: string;
  entitlementKey?: string;
}

/**
 * Complete 19-item customer menu per Section VII.3 of the V1 specification.
 */
export const HUGO_MODULES: HugoModuleDef[] = [
  { key: 'overview', label: 'Tổng quan', group: 'core', description: 'Trạng thái tổng thể ngôi nhà, Hugo Box và đề xuất từ HUGO AI.' },
  { key: 'hugo_ai', label: 'HUGO AI', group: 'core', description: 'Trợ lý AI riêng của ngôi nhà: chẩn đoán, hỏi đáp dữ liệu thật, tạo tự động hóa và báo cáo định kỳ.', entitlementKey: 'hugo_ai' },
  { key: 'security', label: 'An ninh', group: 'core', description: 'Chế độ bảo vệ, cảnh báo chống trộm, khung giờ và vùng an ninh.', entitlementKey: 'camera_security' },
  { key: 'camera', label: 'Camera', group: 'core', description: 'Camera Center xem đồng thời 1 / 4 / 8-9 / 16 luồng phụ qua go2rtc và lưu sự kiện Google Drive.', entitlementKey: 'camera_security' },
  { key: 'smart_gate', label: 'Cổng thông minh', group: 'core', description: 'Điều khiển cổng an toàn (phân biệt ACK và trạng thái thật) và nhận diện chủ nhà đa yếu tố.', entitlementKey: 'smart_gate' },
  { key: 'network', label: 'Mạng gia đình', group: 'core', description: 'Sơ đồ mạng động, theo dõi Router/AP, roaming, gateway, DNS, tốc độ mạng và thiết bị mới.', entitlementKey: 'network' },
  { key: 'smart_ac', label: 'Điều hòa', group: 'devices', description: 'Bật/tắt, nhiệt độ, chế độ, hẹn giờ và đề xuất tiết kiệm điện (chỉ kích hoạt khi có thiết bị tương thích).', entitlementKey: 'smart_ac' },
  { key: 'tv_manager', label: 'Tivi', group: 'devices', description: 'Quản lý thời gian xem Smart TV, khung giờ cho phép và lịch sử sử dụng.', entitlementKey: 'tv_manager' },
  { key: 'smart_light', label: 'Chiếu sáng', group: 'devices', description: 'Đèn, công tắc và ổ cắm thông minh.', entitlementKey: 'smart_light' },
  { key: 'smart_energy', label: 'Điện năng', group: 'devices', description: 'Giám sát điện mặt trời, inverter, pin lưu trữ và tối ưu điện dư.', entitlementKey: 'smart_energy' },
  { key: 'smart_garden', label: 'Tưới cây', group: 'devices', description: 'Lịch tưới tự động và cảm biến sân vườn.', entitlementKey: 'smart_garden' },
  { key: 'devices', label: 'Thiết bị', group: 'devices', description: 'Danh sách thiết bị đã khảo sát và driver đang kết nối trong mạng gia đình.' },
  { key: 'automation', label: 'Tự động hóa', group: 'devices', description: 'Quy tắc tự động hóa chạy độc lập trên Hugo Box ngay cả khi mất Internet.' },
  { key: 'members', label: 'Thành viên', group: 'system', description: 'Phân quyền Chủ nhà / Thành viên / Khách theo từng thiết bị và Hugo Connect.' },
  { key: 'notifications', label: 'Thông báo', group: 'system', description: 'Kênh cảnh báo PWA Push, Zalo hợp lệ và tùy chọn chống làm phiền.' },
  { key: 'logs', label: 'Nhật ký', group: 'system', description: 'Nhật ký hoạt động gần nhất, lệnh điều khiển và audit log bảo mật.' },
  { key: 'services', label: 'Dịch vụ', group: 'system', description: 'Các module đang kích hoạt theo gói dịch vụ của ngôi nhà.' },
  { key: 'settings', label: 'Cài đặt', group: 'system', description: 'Cấu hình ngôi nhà, kích hoạt Hugo Box, Google Drive sự kiện và giao diện.' },
  { key: 'support', label: 'Hỗ trợ kỹ thuật', group: 'system', description: 'Cấp hoặc thu hồi quyền hỗ trợ tạm thời cho kỹ thuật viên HUGO CYBERX.' },
];
