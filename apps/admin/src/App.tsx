import { useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Cpu,
  FileText,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { adminApi, type AdminBoxRow, type AdminOverview, type AuditRow } from './api';

const ADMIN_TOKEN_KEY = 'hugo_admin_access_token';

type AdminTab = 'overview' | 'boxes' | 'entitlements' | 'ota' | 'audit';

export function App() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(ADMIN_TOKEN_KEY));
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [boxes, setBoxes] = useState<AdminBoxRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const [serial, setSerial] = useState('');
  const [hardwareType, setHardwareType] = useState('linux-arm64');
  const [targetPhone, setTargetPhone] = useState('');
  const [createdBox, setCreatedBox] = useState<{
    serial: string;
    one_time_box_token: string;
    one_time_activation_code: string;
    activation_expires_at: string;
  } | null>(null);

  const loadData = async (t: string) => {
    setError('');
    try {
      const [ov, bx, au] = await Promise.all([
        adminApi.overview(t),
        adminApi.listBoxes(t),
        adminApi.auditLogs(t).catch(() => ({ audit_logs: [] })),
      ]);
      setOverview(ov);
      setBoxes(bx.boxes);
      setAuditLogs(au.audit_logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu quản trị');
    }
  };

  useEffect(() => {
    if (token) loadData(token);
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await adminApi.login(phone, password);
      if (!['super_admin', 'technician'].includes(res.user.platform_role)) {
        setError('Tài khoản này không có quyền truy cập HUGO ADMIN.');
        return;
      }
      localStorage.setItem(ADMIN_TOKEN_KEY, res.access_token);
      setToken(res.access_token);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    }
  };

  const handleCreateBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !serial.trim()) return;
    setError('');
    try {
      const res = await adminApi.createBox(token, {
        serial: serial.trim().toUpperCase(),
        hardware_type: hardwareType,
        target_phone: targetPhone.trim() || undefined,
      });
      setCreatedBox(res);
      setSerial('');
      setTargetPhone('');
      await loadData(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo Hugo Box');
    }
  };

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/hugo-logo.png" alt="HUGO ADMIN" width={36} height={36} style={{ borderRadius: 9 }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>HUGO ADMIN</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>HUGO CYBERX Console</div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {[
            { key: 'overview', label: 'Tổng quan hệ thống', icon: Activity },
            { key: 'boxes', label: 'Hugo Box & Serial', icon: Box },
            { key: 'entitlements', label: 'Module & Bản quyền', icon: KeyRound },
            { key: 'ota', label: 'Phiên bản & OTA', icon: Cpu },
            { key: 'audit', label: 'Nhật ký quản trị', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                className={`nav-btn ${tab === item.key ? 'active' : ''}`}
                onClick={() => setTab(item.key as AdminTab)}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {token && (
          <button
            type="button"
            className="btn"
            style={{ marginTop: 'auto', justifyContent: 'center' }}
            onClick={() => {
              localStorage.removeItem(ADMIN_TOKEN_KEY);
              setToken(null);
            }}
          >
            <LogOut size={15} /> Đăng xuất
          </button>
        )}
      </aside>

      <main className="admin-main">
        <div className="panel" style={{ borderColor: 'rgba(245, 158, 11, 0.35)', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px' }}>
          <ShieldAlert size={18} color="#f59e0b" />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong>Nguyên tắc bảo vệ quyền riêng tư:</strong> Super Admin quản trị hạ tầng, serial, bản quyền và OTA nhưng <strong>không mặc nhiên có quyền</strong> xem camera, vị trí cá nhân hay điều khiển cổng của khách hàng.
          </span>
        </div>

        {!token ? (
          <section className="panel" style={{ maxWidth: 420 }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Đăng nhập Quản trị viên</h2>
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input placeholder="Số điện thoại quản trị" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              <input type="password" placeholder="Mật khẩu" value={password} onChange={(e) => setPassword(e.target.value)} required />
              {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
              <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>
                Đăng nhập HUGO ADMIN
              </button>
            </form>
          </section>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h1 style={{ margin: 0, fontSize: 21 }}>
                {tab === 'overview' && 'Tổng quan nền tảng HUGO SMART HOME AI'}
                {tab === 'boxes' && 'Quản lý Hugo Box, Serial & Mã kích hoạt'}
                {tab === 'entitlements' && 'Quản lý Module & Hệ thống Entitlement'}
                {tab === 'ota' && 'Quản lý phiên bản phần mềm & OTA Canary'}
                {tab === 'audit' && 'Nhật ký quản trị & Bảo mật'}
              </h1>
              <button type="button" className="btn" onClick={() => loadData(token)}>
                <RefreshCw size={14} /> Làm mới
              </button>
            </div>

            {error && <div className="panel" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>{error}</div>}

            {tab === 'overview' && (
              <div className="grid-4">
                <div className="panel">
                  <div style={{ color: 'var(--text-muted)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Users size={14} /> Tài khoản
                  </div>
                  <div className="mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>
                    {overview?.totals.users ?? 0}
                  </div>
                </div>
                <div className="panel">
                  <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Hộ gia đình</div>
                  <div className="mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>
                    {overview?.totals.homes ?? 0}
                  </div>
                </div>
                <div className="panel">
                  <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Tổng Hugo Box</div>
                  <div className="mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>
                    {boxes.length}
                  </div>
                </div>
                <div className="panel">
                  <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Phiên hỗ trợ đang mở</div>
                  <div className="mono" style={{ fontSize: 26, fontWeight: 700, marginTop: 6 }}>
                    {overview?.totals.active_support_sessions ?? 0}
                  </div>
                </div>
              </div>
            )}

            {tab === 'boxes' && (
              <>
                <section className="panel">
                  <h3 style={{ marginTop: 0, fontSize: 15 }}>Tạo Hugo Box xuất xưởng & Mã kích hoạt một lần</h3>
                  <form onSubmit={handleCreateBox} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <input
                      className="mono"
                      placeholder="Serial (VD: HUGO-BOX-0001)"
                      value={serial}
                      onChange={(e) => setSerial(e.target.value)}
                      required
                    />
                    <select value={hardwareType} onChange={(e) => setHardwareType(e.target.value)}>
                      <option value="linux-arm64">Linux ARM64</option>
                      <option value="linux-x86_64">Linux x86-64 / Mini PC</option>
                      <option value="android-termux">Android / Termux</option>
                      <option value="tv-box">TV Box Linux</option>
                    </select>
                    <input
                      placeholder="SĐT khách dự kiến (tùy chọn)"
                      value={targetPhone}
                      onChange={(e) => setTargetPhone(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary">
                      <Plus size={15} /> Tạo Serial & Mã kích hoạt
                    </button>
                  </form>

                  {createdBox && (
                    <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: 'var(--bg-panel)', border: '1px solid var(--border-strong)', fontSize: 13 }}>
                      <div><strong>Đã khởi tạo Hugo Box {createdBox.serial} (chỉ hiển thị khóa một lần):</strong></div>
                      <div className="mono" style={{ marginTop: 6 }}>Mã kích hoạt khách hàng: {createdBox.one_time_activation_code}</div>
                      <div className="mono" style={{ marginTop: 4 }}>Box Auth Token: {createdBox.one_time_box_token}</div>
                      <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>Hết hạn: {createdBox.activation_expires_at}</div>
                    </div>
                  )}
                </section>

                <section className="panel table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Serial</th>
                        <th>Hộ gia đình</th>
                        <th>Phần cứng</th>
                        <th>Phiên bản</th>
                        <th>Trạng thái</th>
                        <th>Chế độ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {boxes.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                            Chưa có Hugo Box nào được khởi tạo.
                          </td>
                        </tr>
                      ) : (
                        boxes.map((b) => (
                          <tr key={b.id}>
                            <td className="mono">{b.serial}</td>
                            <td>{b.home_name || 'Chưa kích hoạt (Xuất xưởng)'}</td>
                            <td>{b.hardware_type}</td>
                            <td className="mono">{b.software_version}</td>
                            <td>{b.status}</td>
                            <td>{b.shadow_mode ? 'Shadow Mode' : 'Active'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </section>
              </>
            )}

            {(tab === 'entitlements' || tab === 'ota') && (
              <section className="panel">
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  {tab === 'entitlements'
                    ? 'Bảng home_entitlements đã sẵn sàng hỗ trợ các gói free / one_time / subscription. Chưa bật thanh toán trực tuyến theo yêu cầu Baseline V1.'
                    : 'Bảng ota_releases và ota_rollouts (chữ ký Ed25519 + SHA-256 + rollout theo nhóm Canary) sẽ được kích hoạt cùng bộ cài Hugo Box ở Bước 10 & Giai đoạn 15.'}
                </p>
              </section>
            )}

            {tab === 'audit' && (
              <section className="panel table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Hành động</th>
                      <th>Tài nguyên</th>
                      <th>Kết quả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ color: 'var(--text-muted)' }}>Chưa có bản ghi nhật ký.</td>
                      </tr>
                    ) : (
                      auditLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="mono">{l.created_at}</td>
                          <td className="mono">{l.action}</td>
                          <td className="mono">{l.resource}</td>
                          <td>{l.result}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
