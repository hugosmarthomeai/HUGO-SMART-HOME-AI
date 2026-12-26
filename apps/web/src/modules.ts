export interface NavGroupDef {
  key: string;
  label: string;
  icon: string;
  groupStart?: boolean;
  subTabs?: Array<{ key: string; label: string; description: string }>;
  description: string;
}

/**
 * Exact 12 baseline sidebar items + compact HUGO AI priority entry (03_FUNCTION_MAP.md),
 * preserving ALL 19 functions via sub-tabs without losing a single route or feature.
 */
export const HUGO_NAV_GROUPS: NavGroupDef[] = [
  { key: 'overview', label: 'Tổng quan', icon: 'home', description: 'Trung tâm điều khiển ngôi nhà thông minh.' },
  { key: 'hugo_ai', label: 'HUGO AI', icon: 'ai', description: 'Trợ lý AI riêng của ngôi nhà: chẩn đoán, hỏi đáp dữ liệu thật, tự động hóa và báo cáo.' },
  {
    key: 'camera',
    label: 'Camera AI',
    icon: 'camera',
    description: 'Camera trực tiếp (go2rtc substream/mainstream), AI phát hiện người/phương tiện và an ninh.',
    subTabs: [
      { key: 'camera', label: 'Camera trực tiếp', description: 'Xem đồng thời 1 / 4 / 8-9 / 16 luồng phụ qua go2rtc và lưu sự kiện Google Drive.' },
      { key: 'security', label: 'An ninh', description: 'Chế độ bảo vệ, khung giờ an ninh, vùng bảo vệ và chống cảnh báo trùng lặp.' },
    ],
  },
  { key: 'smart_gate', label: 'Cổng thông minh', icon: 'gate', description: 'Điều khiển cổng an toàn (phân biệt ACK và trạng thái thật, Shadow Mode mặc định) & nhận diện chủ nhà đa yếu tố.' },
  { key: 'smart_ac', label: 'Điều hòa', icon: 'ac', description: 'Bật/tắt, nhiệt độ, chế độ, hẹn giờ và đề xuất tiết kiệm điện.' },
  { key: 'tv_manager', label: 'Tivi & Giải trí', icon: 'tv', description: 'Quản lý thời gian xem Smart TV, khung giờ cho phép và lịch sử sử dụng.' },
  {
    key: 'network',
    label: 'Mạng & Thiết bị',
    icon: 'network',
    description: 'Sơ đồ mạng động, Router/AP, roaming, gateway, DNS và danh sách thiết bị LAN thật từ Hugo Box.',
    subTabs: [
      { key: 'network', label: 'Mạng gia đình', description: 'Giám sát thiết bị LAN, độ tin cậy, cổng dịch vụ và sự cố mạng.' },
      { key: 'devices', label: 'Thiết bị', description: 'Danh mục thiết bị đã nhận diện và driver đang kết nối.' },
    ],
  },
  {
    key: 'automation',
    label: 'Tự động hóa',
    icon: 'automation',
    description: 'Quy tắc tự động hóa chạy cục bộ trên Hugo Box ngay cả khi mất Internet, kèm Chiếu sáng & Tưới cây.',
    subTabs: [
      { key: 'automation', label: 'Quy tắc tự động', description: 'Automation Engine độc lập, yêu cầu xác nhận chủ nhà trước khi bật.' },
      { key: 'smart_light', label: 'Chiếu sáng', description: 'Đèn, công tắc và ổ cắm thông minh.' },
      { key: 'smart_garden', label: 'Tưới cây', description: 'Lịch tưới tự động và cảm biến sân vườn.' },
    ],
  },
  { key: 'smart_energy', label: 'Điện năng (Solar)', icon: 'sun', description: 'Giám sát điện mặt trời, inverter, pin lưu trữ và tối ưu điện dư.' },
  { key: 'logs', label: 'Nhật ký & Báo cáo', icon: 'clipboard', groupStart: true, description: 'Nhật ký hoạt động gần đây, lệnh điều khiển và báo cáo định kỳ.' },
  { key: 'members', label: 'Thành viên', icon: 'users', description: 'Phân quyền Chủ nhà / Thành viên / Khách theo từng thiết bị và Hugo Connect.' },
  {
    key: 'services',
    label: 'Dịch vụ & Bản quyền',
    icon: 'license',
    description: 'Các module đang kích hoạt theo entitlement và quản lý phiên hỗ trợ kỹ thuật tạm thời.',
    subTabs: [
      { key: 'services', label: 'Dịch vụ & Module', description: 'Trạng thái kích hoạt module (free / one-time / subscription).' },
      { key: 'support', label: 'Hỗ trợ kỹ thuật', description: 'Cấp hoặc thu hồi quyền hỗ trợ tạm thời cho kỹ thuật viên HUGO CYBERX.' },
    ],
  },
  {
    key: 'settings',
    label: 'Cài đặt hệ thống',
    icon: 'settings',
    description: 'Thiết lập ngôi nhà, kích hoạt Hugo Box, Thông báo, Chế độ nhẹ, giao diện Sáng/Tối và Yêu thích.',
    subTabs: [
      { key: 'settings', label: 'Ngôi nhà & Hugo Box', description: 'Tạo ngôi nhà, nhập mã kích hoạt Box 1 lần và tùy chọn giao diện.' },
      { key: 'integrations', label: 'Kết nối API & Cảnh báo', description: 'Gắn API Key AI (Gemini/OpenAI/OpenRouter), kênh đẩy cảnh báo (Telegram/Webhook/Zalo) và sinh API Key giám sát ngoài.' },
      { key: 'notifications', label: 'Thông báo', description: 'Kênh cảnh báo PWA Push, Zalo hợp lệ và chống làm phiền.' },
    ],
  },
];
