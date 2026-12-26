import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Cpu,
  Download,
  Home,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Star,
  Sun,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { hugoApi, type DiscoveredLanDevice, type HomeDetail, type HomeSummary, type UserProfile } from './api';
import { HUGO_MODULES } from './modules';
import { usePwaInstall } from './pwa';
import { HomeBlueprint } from './components/HomeBlueprint';
import { ShortcutModal } from './components/ShortcutModal';

const TOKEN_KEY = 'hugo_web_access_token';
const FAV_KEY = 'hugo_web_favorite_modules';

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [lightweightMode, setLightweightMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeModule, setActiveModule] = useState('overview');
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(saved) ? saved : ['hugo_ai', 'camera', 'smart_gate', 'network'];
    } catch {
      return ['hugo_ai', 'camera', 'smart_gate', 'network'];
    }
  });

  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [homes, setHomes] = useState<HomeSummary[]>([]);
  const [activeHomeId, setActiveHomeId] = useState<string>('');
  const [homeDetail, setHomeDetail] = useState<HomeDetail | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [showShortcutModal, setShowShortcutModal] = useState(false);

  // Auth form states
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [authError, setAuthError] = useState('');

  // Home & Box forms
  const [newHomeName, setNewHomeName] = useState('');
  const [activationCode, setActivationCode] = useState('');

  const pwa = usePwaInstall();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    hugoApi
      .health()
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setHomes([]);
      setHomeDetail(null);
      return;
    }
    Promise.all([hugoApi.me(token), hugoApi.listHomes(token)])
      .then(([meRes, homesRes]) => {
        setUser(meRes.user);
        setHomes(homesRes.homes);
        if (homesRes.homes.length > 0 && !activeHomeId) {
          setActiveHomeId(homesRes.homes[0].id);
        }
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      });
  }, [token]);

  useEffect(() => {
    if (!token || !activeHomeId) {
      setHomeDetail(null);
      return;
    }
    hugoApi
      .getHomeDetail(token, activeHomeId)
      .then(setHomeDetail)
      .catch(() => setHomeDetail(null));
  }, [token, activeHomeId]);

  const toggleFavorite = (key: string) => {
    setFavorites((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleShortcutClick = async () => {
    if (pwa.canNativeInstall) {
      const result = await pwa.triggerNativeInstall();
      if (result === 'accepted') return;
    }
    setShowShortcutModal(true);
  };

  const handleRequestOtp = async () => {
    setAuthError('');
    setDevOtpHint('');
    try {
      const res = await hugoApi.requestOtp(phone, 'register');
      if (res.dev_otp) {
        setDevOtpHint(`Mã OTP thử nghiệm (Development): ${res.dev_otp}`);
        setOtp(res.dev_otp);
      } else {
        setDevOtpHint('Đã gửi mã OTP tới số điện thoại của bạn.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể gửi OTP');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res =
        authTab === 'login'
          ? await hugoApi.login(phone, password)
          : await hugoApi.register({ phone, otp, password, display_name: displayName });
      localStorage.setItem(TOKEN_KEY, res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setShowAuthModal(false);
      setPassword('');
      setOtp('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    }
  };

  const handleCreateHome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newHomeName.trim()) return;
    try {
      const created = await hugoApi.createHome(token, newHomeName.trim());
      const updated = await hugoApi.listHomes(token);
      setHomes(updated.homes);
      setActiveHomeId(created.id);
      setNewHomeName('');
      setStatusMessage(`Đã tạo ngôi nhà "${created.name}".`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể tạo ngôi nhà');
    }
  };

  const handleActivateBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeHomeId || !activationCode.trim()) return;
    try {
      const res = await hugoApi.activateBox(token, activeHomeId, activationCode.trim());
      setActivationCode('');
      const detail = await hugoApi.getHomeDetail(token, activeHomeId);
      setHomeDetail(detail);
      setStatusMessage(`Đã gán Hugo Box (${res.box_id.slice(0, 8)}...) vào ngôi nhà.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Kích hoạt Box thất bại');
    }
  };

  const currentHomeName = homeDetail?.home.name || homes.find((h) => h.id === activeHomeId)?.name || 'Chưa chọn ngôi nhà';
  const activeBoxes = homeDetail?.boxes ?? [];
  const hasOnlineBox = activeBoxes.some((b) => b.status === 'online');
  const isShadowMode = activeBoxes.length === 0 || activeBoxes.some((b) => b.shadow_mode === 1);
  const discoveredDevices = useMemo<DiscoveredLanDevice[]>(() => {
    const out: DiscoveredLanDevice[] = [];
    for (const b of activeBoxes) {
      if (!b.telemetry_json) continue;
      try {
        const parsed = JSON.parse(b.telemetry_json) as { discovered_devices?: DiscoveredLanDevice[] };
        if (Array.isArray(parsed.discovered_devices)) out.push(...parsed.discovered_devices);
      } catch {
        // ignore malformed telemetry
      }
    }
    return out;
  }, [activeBoxes]);
  const currentModuleDef = useMemo(
    () => HUGO_MODULES.find((m) => m.key === activeModule) ?? HUGO_MODULES[0],
    [activeModule]
  );

  const refreshHomeDetail = () => {
    if (!token || !activeHomeId) return;
    hugoApi.getHomeDetail(token, activeHomeId).then(setHomeDetail).catch(() => {});
  };

  return (
    <div className="app-shell">
      {/* Topbar */}
      <header className="topbar">
        <div className="brand-group">
          <button
            type="button"
            className="btn btn-ghost mobile-menu-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Mở menu"
          >
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <img src="/hugo-logo.png" alt="HUGO SMART HOME AI" className="brand-logo" />
          <div>
            <div className="brand-title">HUGO SMART HOME AI</div>
            <div className="brand-slogan">AI-Powered Living</div>
          </div>
        </div>

        <div className="topbar-meta">
          {homes.length > 0 && (
            <select
              aria-label="Chọn ngôi nhà"
              className="btn"
              value={activeHomeId}
              onChange={(e) => setActiveHomeId(e.target.value)}
            >
              {homes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          )}

          <span className="pill" title="Trạng thái kết nối Hugo Box">
            <span className={`dot ${hasOnlineBox ? 'ok' : activeBoxes.length > 0 ? 'warn' : ''}`} />
            Box: {activeBoxes.length === 0 ? 'Chưa gắn' : hasOnlineBox ? 'Trực tuyến' : 'Chờ kết nối'}
          </span>

          <span className="pill" title="Trạng thái HUGO AI CORE">
            <Cpu size={14} />
            AI: {apiOnline ? 'Sẵn sàng' : apiOnline === false ? 'Ngoại tuyến' : 'Đang kiểm tra'}
          </span>

          {!pwa.isStandalone && (
            <button type="button" className="btn btn-primary" onClick={handleShortcutClick}>
              <Download size={15} />
              Tạo lối tắt
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Đổi giao diện sáng tối"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button type="button" className="btn btn-ghost" onClick={() => setActiveModule('notifications')} aria-label="Thông báo">
            <Bell size={16} />
          </button>

          {user ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                localStorage.removeItem(TOKEN_KEY);
                setToken(null);
              }}
              title="Đăng xuất"
            >
              <User size={15} />
              <span>{user.display_name}</span>
              <LogOut size={14} />
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setShowAuthModal(true)}>
              <LogIn size={15} />
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      {/* Sidebar (19 official modules) */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div>
          <div className="sidebar-section-label">
            <span>Yêu thích nhanh</span>
            <Star size={13} />
          </div>
          <div className="nav-list">
            {HUGO_MODULES.filter((m) => favorites.includes(m.key)).map((m) => (
              <button
                key={`fav-${m.key}`}
                type="button"
                className={`nav-item ${activeModule === m.key ? 'active' : ''}`}
                onClick={() => {
                  setActiveModule(m.key);
                  setSidebarOpen(false);
                }}
              >
                <span className="nav-item-left">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="sidebar-section-label">
            <span>Tất cả chức năng ({HUGO_MODULES.length})</span>
          </div>
          <div className="nav-list">
            {HUGO_MODULES.map((m) => {
              const isFav = favorites.includes(m.key);
              return (
                <div key={m.key} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <button
                    type="button"
                    className={`nav-item ${activeModule === m.key ? 'active' : ''}`}
                    onClick={() => {
                      setActiveModule(m.key);
                      setSidebarOpen(false);
                    }}
                  >
                    <span className="nav-item-left">{m.label}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: 6, border: 'none' }}
                    onClick={() => toggleFavorite(m.key)}
                    aria-label={`Ghim ${m.label}`}
                    title="Ghim vào yêu thích"
                  >
                    <Star size={13} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        {statusMessage && (
          <div className="panel" style={{ borderColor: 'var(--border-strong)', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13.5 }}>{statusMessage}</span>
            <button type="button" className="btn btn-ghost" onClick={() => setStatusMessage('')}>
              <X size={15} />
            </button>
          </div>
        )}

        <div className="page-header">
          <div>
            <h1 className="page-title">{currentModuleDef.label}</h1>
            <p className="page-subtitle">{currentModuleDef.description}</p>
          </div>
          {activeModule === 'overview' && (
            <button
              type="button"
              className="btn"
              onClick={() => setLightweightMode((v) => !v)}
            >
              {lightweightMode ? 'Bật sơ đồ tương tác' : 'Chế độ nhẹ (thiết bị yếu)'}
            </button>
          )}
        </div>

        {activeModule === 'overview' ? (
          <>
            <div className="grid-2">
              <section className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <Home size={17} /> Tổng quan ngôi nhà thông minh
                  </h2>
                  <span className={`badge ${isShadowMode ? 'warn' : 'cyan'}`}>
                    {isShadowMode ? 'Shadow Mode (Giám sát)' : 'Vận hành chuẩn'}
                  </span>
                </div>
                <HomeBlueprint
                  homeName={currentHomeName}
                  boxCount={activeBoxes.length}
                  boxOnline={hasOnlineBox}
                  shadowMode={isShadowMode}
                  lightweightMode={lightweightMode}
                  discoveredDevices={discoveredDevices}
                  onSelectModule={setActiveModule}
                />
              </section>

              <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="panel-header" style={{ marginBottom: 0 }}>
                  <h2 className="panel-title">
                    <ShieldCheck size={17} /> Thiết lập nhanh ngôi nhà
                  </h2>
                  <span className="badge">{user ? 'Đã đăng nhập' : 'Khách'}</span>
                </div>

                {!user ? (
                  <div className="empty-state">
                    <strong>Chưa đăng nhập tài khoản khách hàng</strong>
                    <p>
                      Đăng nhập bằng số điện thoại để quản lý ngôi nhà, kích hoạt Hugo Box từ mã QR và xem dữ liệu thực tế.
                    </p>
                    <div>
                      <button type="button" className="btn btn-primary" onClick={() => setShowAuthModal(true)}>
                        Đăng nhập / Đăng ký SĐT
                      </button>
                    </div>
                  </div>
                ) : homes.length === 0 ? (
                  <form onSubmit={handleCreateHome}>
                    <div className="field">
                      <label htmlFor="new-home-name">Tạo ngôi nhà đầu tiên của bạn</label>
                      <input
                        id="new-home-name"
                        placeholder="Ví dụ: Nhà Phố Quận 7"
                        value={newHomeName}
                        onChange={(e) => setNewHomeName(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-primary">
                      <Plus size={15} /> Tạo ngôi nhà
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleActivateBox}>
                    <div className="field">
                      <label htmlFor="box-code">Kích hoạt Hugo Box (mã một lần từ HUGO CYBERX)</label>
                      <input
                        id="box-code"
                        className="mono"
                        placeholder="HUGO-XXXXXXXXXXXX"
                        value={activationCode}
                        onChange={(e) => setActivationCode(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-primary">
                      Kích hoạt Hugo Box
                    </button>
                  </form>
                )}

                <div className="empty-state">
                  <strong>Đề xuất từ HUGO AI CORE</strong>
                  <p>
                    Chưa có dữ liệu cảm biến hoặc thiết bị thật để phân tích. HUGO AI chỉ đưa ra chẩn đoán và đề xuất dựa trên dữ liệu đã xác thực từ Hugo Box.
                  </p>
                </div>
              </section>
            </div>

            <div className="grid-4">
              {[
                { key: 'camera', title: 'Camera trực tiếp', state: 'Chưa gắn camera', note: 'Hỗ trợ go2rtc 1/4/8-9/16 luồng phụ' },
                { key: 'smart_gate', title: 'Trạng thái cổng', state: 'Chưa cấu hình', note: 'Mặc định Shadow Mode an toàn' },
                {
                  key: 'network',
                  title: 'Mạng gia đình',
                  state: discoveredDevices.length > 0 ? `${discoveredDevices.length} thiết bị LAN` : 'Chưa khảo sát',
                  note: hasOnlineBox ? 'Đồng bộ trực tiếp từ Hugo Box' : 'Theo dõi Router, AP, roaming, DNS',
                },
                {
                  key: 'devices',
                  title: 'Hugo Box & Thiết bị',
                  state: activeBoxes.length > 0 ? `${activeBoxes.length} Box (${hasOnlineBox ? 'Online' : 'Offline'})` : '0 Box',
                  note: 'Chỉ hiển thị thiết bị thật từ Hugo Box',
                },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="panel"
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => setActiveModule(item.key)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 14 }}>{item.title}</strong>
                    <span className={`badge ${item.key === 'network' && discoveredDevices.length > 0 ? 'cyan' : ''}`}>{item.state}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>{item.note}</p>
                </button>
              ))}
            </div>
          </>
        ) : (activeModule === 'network' || activeModule === 'devices') && discoveredDevices.length > 0 ? (
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Wrench size={17} /> Thiết bị LAN thực tế từ Hugo Box ({discoveredDevices.length})
              </h2>
              <button type="button" className="btn" onClick={refreshHomeDetail}>
                Làm mới từ Cloud
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px' }}>Địa chỉ IP</th>
                    <th style={{ padding: '8px 10px' }}>MAC</th>
                    <th style={{ padding: '8px 10px' }}>Phân loại</th>
                    <th style={{ padding: '8px 10px' }}>Cổng mở</th>
                    <th style={{ padding: '8px 10px' }}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {discoveredDevices.map((d) => (
                    <tr key={`${d.ip}-${d.mac}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td className="mono" style={{ padding: '9px 10px' }}>{d.ip}</td>
                      <td className="mono" style={{ padding: '9px 10px' }}>{d.mac}</td>
                      <td style={{ padding: '9px 10px' }}>{d.category} <span style={{ color: 'var(--text-muted)' }}>({d.confidence})</span></td>
                      <td className="mono" style={{ padding: '9px 10px' }}>{d.open_ports.length ? d.open_ports.join(', ') : '—'}</td>
                      <td style={{ padding: '9px 10px' }}><span className="badge cyan">{d.state}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Wrench size={17} /> Trạng thái module: {currentModuleDef.label}
              </h2>
              <span className="badge">Chưa kích hoạt thiết bị</span>
            </div>
            <div className="empty-state">
              <strong>Module chưa có dữ liệu thiết bị thực tế</strong>
              <p>
                Theo nguyên tắc minh bạch của HUGO SMART HOME AI, giao diện không hiển thị số liệu giả lập. Hãy kết nối Hugo Box và hoàn tất khảo sát mạng / cấu hình driver tương ứng để kích hoạt module <strong>{currentModuleDef.label}</strong>.
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Đăng nhập tài khoản">
          <div className="modal-card">
            <div className="panel-header">
              <h3 className="panel-title">
                {authTab === 'login' ? 'Đăng nhập HUGO SMART HOME AI' : 'Đăng ký tài khoản mới'}
              </h3>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAuthModal(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                className={`btn ${authTab === 'login' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setAuthTab('login')}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                className={`btn ${authTab === 'register' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setAuthTab('register')}
              >
                Đăng ký SĐT
              </button>
            </div>

            <form onSubmit={handleAuthSubmit}>
              <div className="field">
                <label htmlFor="auth-phone">Số điện thoại</label>
                <input
                  id="auth-phone"
                  type="tel"
                  placeholder="0912345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              {authTab === 'register' && (
                <>
                  <div className="field">
                    <label htmlFor="auth-name">Tên hiển thị</label>
                    <input
                      id="auth-name"
                      placeholder="Ví dụ: Anh Đức"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="auth-otp">Mã xác thực OTP</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        id="auth-otp"
                        className="mono"
                        placeholder="6 chữ số"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        style={{ flex: 1 }}
                        required
                      />
                      <button type="button" className="btn" onClick={handleRequestOtp}>
                        Lấy OTP
                      </button>
                    </div>
                  </div>
                  {devOtpHint && (
                    <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--accent-cyan)' }}>{devOtpHint}</p>
                  )}
                </>
              )}

              <div className="field">
                <label htmlFor="auth-pass">Mật khẩu (tối thiểu 8 ký tự)</label>
                <input
                  id="auth-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>

              {authError && (
                <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--status-danger)' }}>{authError}</p>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                {authTab === 'login' ? 'Đăng nhập' : 'Xác thực & Tạo tài khoản'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showShortcutModal && (
        <ShortcutModal
          isIos={pwa.isIos}
          iosMajorVersion={pwa.iosMajorVersion}
          onClose={() => setShowShortcutModal(false)}
        />
      )}
    </div>
  );
}
