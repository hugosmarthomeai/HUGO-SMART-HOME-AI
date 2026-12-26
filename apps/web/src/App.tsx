import { useEffect, useMemo, useState } from 'react';
import {
  hugoApi,
  type AutomationRule,
  type BoxTelemetry,
  type DiscoveredLanDevice,
  type HomeDetail,
  type HomeSummary,
  type UserProfile,
} from './api';
import { AutomationView } from './components/AutomationView';
import { CameraCenterView } from './components/CameraCenterView';
import { HugoAiView } from './components/HugoAiView';
import { HugoIcon } from './components/HugoIcon';
import { IntegrationsView } from './components/IntegrationsView';
import { MembersSupportLogsView } from './components/MembersSupportLogsView';
import { NetworkDevicesView } from './components/NetworkDevicesView';
import { ShortcutModal } from './components/ShortcutModal';
import { SolarDetailView } from './components/SolarDetailView';
import { DEFAULT_HOTSPOTS } from './hotspots';
import { HUGO_NAV_GROUPS } from './modules';
import { usePwaInstall } from './pwa';

const TOKEN_KEY = 'hugo_web_access_token';
const LIGHTWEIGHT_KEY = 'hugo_web_lightweight_mode';

function formatVnClock(now: Date): { time: string; date: string } {
  const time = now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const weekday = now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const dmy = now.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return { time, date: `${capWeekday}, ${dmy}` };
}

function formatUptime(sec?: number): string {
  if (typeof sec !== 'number' || sec < 0) return 'Chưa có dữ liệu uptime';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `Uptime: ${d} ngày ${pad(h)}:${pad(m)}:${pad(s)}` : `Uptime: ${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [lightweightMode, setLightweightMode] = useState<boolean>(() => localStorage.getItem(LIGHTWEIGHT_KEY) === '1');
  const [navOpen, setNavOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('overview');
  const [activeSubTab, setActiveSubTab] = useState('');
  const [now, setNow] = useState(() => new Date());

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

  // Forms
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [authError, setAuthError] = useState('');
  const [newHomeName, setNewHomeName] = useState('');
  const [activationCode, setActivationCode] = useState('');

  const pwa = usePwaInstall();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(LIGHTWEIGHT_KEY, lightweightMode ? '1' : '0');
  }, [lightweightMode]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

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
    const fetchDetail = () => {
      hugoApi.getHomeDetail(token, activeHomeId).then(setHomeDetail).catch(() => {});
    };
    fetchDetail();
    const timer = setInterval(fetchDetail, 25_000);
    return () => clearInterval(timer);
  }, [token, activeHomeId]);

  const navigate = (navKey: string, subKey?: string) => {
    setActiveNav(navKey);
    const group = HUGO_NAV_GROUPS.find((g) => g.key === navKey);
    setActiveSubTab(subKey || group?.subTabs?.[0]?.key || navKey);
    setNavOpen(false);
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
      setStatusMessage(`Đã kích hoạt Hugo Box (${res.box_id.slice(0, 8)}...) vào ngôi nhà.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Kích hoạt Box thất bại');
    }
  };

  const [scanning, setScanning] = useState(false);

  const refreshHomeDetail = () => {
    if (!token || !activeHomeId) return;
    hugoApi.getHomeDetail(token, activeHomeId).then(setHomeDetail).catch(() => {});
  };

  const handleTriggerScan = async () => {
    if (!token || !activeHomeId || !primaryBox) return;
    setScanning(true);
    try {
      const res = await hugoApi.triggerBoxScan(token, activeHomeId, primaryBox.id);
      setStatusMessage(res.message);
      setTimeout(() => {
        refreshHomeDetail();
        setScanning(false);
      }, 12_000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể gửi lệnh quét mạng');
      setScanning(false);
    }
  };

  // Real derived state from Cloud API & Hugo Box (ZERO fabricated numbers)
  const activeBoxes = homeDetail?.boxes ?? [];
  const primaryBox = activeBoxes[0] ?? null;
  const hasOnlineBox = activeBoxes.some((b) => b.status === 'online');
  const isShadowMode = !primaryBox || primaryBox.shadow_mode === 1;

  const [connectDevice, setConnectDevice] = useState<DiscoveredLanDevice | null>(null);
  const [camName, setCamName] = useState('');
  const [camVendor, setCamVendor] = useState('dahua_nvr');
  const [camChannel, setCamChannel] = useState(1);
  const [camUser, setCamUser] = useState('admin');
  const [camPass, setCamPass] = useState('');
  const [connecting, setConnecting] = useState(false);

  const handleConnectCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeHomeId || !primaryBox || !connectDevice) return;
    setConnecting(true);
    try {
      const res = await hugoApi.sendBoxCommand(token, activeHomeId, primaryBox.id, 'camera.bind_rtsp', {
        name: camName.trim() || `Camera ${connectDevice.ip}`,
        ip: connectDevice.ip,
        vendor: camVendor,
        channel: camChannel,
        username: camUser.trim(),
        password: camPass,
      });
      setStatusMessage(res.message);
      setCamPass('');
      setConnectDevice(null);
      setTimeout(() => refreshHomeDetail(), 12_000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể gửi cấu hình camera');
    } finally {
      setConnecting(false);
    }
  };

  const handleBindNvrBatch = async (payload: {
    ip: string;
    vendor: string;
    username: string;
    password: string;
    start_channel: number;
    end_channel: number;
    name_prefix: string;
  }) => {
    if (!token || !activeHomeId || !primaryBox) return;
    const res = await hugoApi.sendBoxCommand(token, activeHomeId, primaryBox.id, 'camera.bind_nvr_batch', payload);
    setStatusMessage(res.message);
    setTimeout(() => refreshHomeDetail(), 15_000);
  };

  const handleRemoveCamera = async (cameraId: string) => {
    if (!token || !activeHomeId || !primaryBox) return;
    try {
      const res = await hugoApi.sendBoxCommand(token, activeHomeId, primaryBox.id, 'camera.remove', { id: cameraId });
      setStatusMessage(res.message);
      setTimeout(() => refreshHomeDetail(), 8_000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể xóa camera');
    }
  };

  const handleSaveAutomationRule = async (rule: AutomationRule) => {
    if (!token || !activeHomeId || !primaryBox) return;
    try {
      const res = await hugoApi.sendBoxCommand(
        token,
        activeHomeId,
        primaryBox.id,
        'automation.upsert_rule',
        rule as unknown as Record<string, unknown>
      );
      setStatusMessage(res.message);
      setTimeout(() => refreshHomeDetail(), 8_000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể đồng bộ quy tắc tự động');
    }
  };

  const handleDeleteAutomationRule = async (ruleId: string) => {
    if (!token || !activeHomeId || !primaryBox) return;
    try {
      const res = await hugoApi.sendBoxCommand(token, activeHomeId, primaryBox.id, 'automation.delete_rule', {
        id: ruleId,
      });
      setStatusMessage(res.message);
      setTimeout(() => refreshHomeDetail(), 8_000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Không thể xóa quy tắc tự động');
    }
  };

  const boxTelemetry = useMemo(() => {
    if (!primaryBox?.telemetry_json) return null;
    try {
      return JSON.parse(primaryBox.telemetry_json) as BoxTelemetry;
    } catch {
      return null;
    }
  }, [primaryBox]);

  const discoveredDevices = boxTelemetry?.discovered_devices ?? [];
  const discoveredCameras = useMemo(
    () => discoveredDevices.filter((d) => d.category === 'camera'),
    [discoveredDevices]
  );
  const discoveredSolar = useMemo(
    () => discoveredDevices.filter((d) => d.category === 'solar_inverter'),
    [discoveredDevices]
  );

  const diskUsedPct = useMemo(() => {
    const total = boxTelemetry?.storage_total_gb;
    const free = boxTelemetry?.storage_free_gb;
    if (typeof total === 'number' && total > 0 && typeof free === 'number') {
      return Math.max(0, Math.min(100, Math.round(((total - free) / total) * 100)));
    }
    return null;
  }, [boxTelemetry]);

  const clock = useMemo(() => formatVnClock(now), [now]);
  const currentNavDef = useMemo(
    () => HUGO_NAV_GROUPS.find((g) => g.key === activeNav) ?? HUGO_NAV_GROUPS[0],
    [activeNav]
  );

  const roleLabel =
    homeDetail?.membership.role === 'home_owner'
      ? 'Chủ nhà'
      : homeDetail?.membership.role === 'member'
        ? 'Thành viên'
        : homeDetail?.membership.role === 'guest'
          ? 'Khách'
          : user
            ? 'Tài khoản'
            : 'Chưa đăng nhập';

  const configuredCameras = boxTelemetry?.configured_cameras ?? [];
  const cameraSlots = useMemo(() => {
    const slots = [0, 1, 2, 3].map((idx) => {
      const cfgCam = configuredCameras[idx];
      if (cfgCam) {
        return {
          title: cfgCam.name,
          status:
            cfgCam.status === 'online'
              ? `go2rtc Trực tuyến (${cfgCam.ip} · Kênh ${cfgCam.channel})`
              : cfgCam.error || `Đã nạp go2rtc (${cfgCam.status})`,
          dotClass: cfgCam.status === 'online' ? 'live' : 'lan',
          snapshot: cfgCam.snapshot || '',
        };
      }
      const cam = discoveredCameras[idx];
      if (cam) {
        return {
          title: `Camera LAN #${idx + 1} (${cam.ip})`,
          status: 'Phát hiện cổng 554 · bấm để kết nối',
          dotClass: 'lan',
          snapshot: '',
        };
      }
      return {
        title: `Vị trí Camera #${idx + 1}`,
        status: 'Chưa cấu hình luồng go2rtc',
        dotClass: '',
        snapshot: '',
      };
    });
    return slots;
  }, [configuredCameras, discoveredCameras]);

  return (
    <div className={`app ${navOpen ? 'nav-open' : ''} ${lightweightMode ? 'lightweight' : ''}`}>
      {/* ===== SIDEBAR (Exact V1.0 Design: Logo + 12 Baseline + HUGO AI + Lotus Footer) ===== */}
      <aside className="sidebar" aria-label="Điều hướng chính">
        <button type="button" className="brand" onClick={() => navigate('overview')}>
          <img src="/hugo-logo.png" alt="HUGO CORE" />
          <span>
            <strong>HUGO</strong>
            <small>SMART HOME AI</small>
          </span>
        </button>

        <nav>
          {HUGO_NAV_GROUPS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={[
                'nav-item',
                activeNav === item.key ? 'active' : '',
                item.groupStart ? 'group-start' : '',
                item.key === 'hugo_ai' ? 'nav-ai' : '',
                item.key === 'smart_energy' ? 'nav-solar' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => navigate(item.key)}
            >
              <HugoIcon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <footer className="brand-footer">
          <img src="/ui/sidebar-lotus.webp" alt="" />
          <span>Hugo Cyberx</span>
        </footer>
      </aside>

      {/* ===== HEADER (83px: Home Selector | Hugo Box + Uptime | Tạo lối tắt | Bell | Profile) ===== */}
      <header className="topbar">
        <button
          type="button"
          className="mobile-nav"
          aria-label="Mở menu"
          onClick={() => setNavOpen((v) => !v)}
        >
          ☰
        </button>

        <div className="home-meta">
          <div className="home-symbol">
            <HugoIcon name="home" />
          </div>
          <div>
            {homes.length > 0 ? (
              <select
                aria-label="Chọn ngôi nhà"
                className="home-select"
                value={activeHomeId}
                onChange={(e) => setActiveHomeId(e.target.value)}
              >
                {homes.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            ) : (
              <strong style={{ fontSize: '1.2em' }}>
                {user ? 'Chưa tạo ngôi nhà' : 'HUGO SMART HOME AI'}
              </strong>
            )}
            <span className="sub">
              <HugoIcon name="pin" />
              {homeDetail?.home.address_label || (isShadowMode ? 'Chế độ Shadow Mode (Giám sát)' : 'Vận hành tiêu chuẩn')}
            </span>
          </div>
        </div>

        <div className="box-status">
          <img src="/ui/hugo-box.webp" alt="Hugo Box" />
          <div>
            <strong>
              {primaryBox ? primaryBox.serial : 'Hugo Box'}
              <span className={`pill ${hasOnlineBox ? 'good' : primaryBox ? 'warn' : ''}`}>
                {hasOnlineBox ? 'Trực tuyến' : primaryBox ? 'Ngoại tuyến' : 'Chưa gắn'}
              </span>
            </strong>
            <span className="sub">
              {hasOnlineBox
                ? formatUptime(boxTelemetry?.uptime_sec)
                : primaryBox
                  ? 'Chờ Hugo Box gửi nhịp tim'
                  : 'Vào Cài đặt để ghép mã kích hoạt'}
            </span>
          </div>
        </div>

        <div className="top-actions">
          {!pwa.isStandalone && (
            <button type="button" className="shortcut" onClick={handleShortcutClick}>
              <HugoIcon name="phone" />
              <span>Tạo lối tắt</span>
              <HugoIcon name="arrow" />
            </button>
          )}

          <button
            type="button"
            className="bell"
            aria-label="Thông báo"
            onClick={() => navigate('settings', 'notifications')}
          >
            <HugoIcon name="bell" />
            {!hasOnlineBox && user && <b>1</b>}
          </button>

          {user ? (
            <button
              type="button"
              className="profile"
              onClick={() => navigate('settings', 'settings')}
              title="Tài khoản & Cài đặt"
            >
              <span className="avatar">
                <HugoIcon name="person" />
              </span>
              <span>
                <strong>{user.display_name}</strong>
                <small>{roleLabel}</small>
              </span>
              <HugoIcon name="chevron" />
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => setShowAuthModal(true)}>
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      {/* ===== MAIN WORKSPACE ===== */}
      <main className="dashboard">
        {statusMessage && (
          <div
            className="panel"
            style={{
              margin: '10px 16px 0',
              padding: '10px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderColor: 'var(--accent)',
            }}
          >
            <span>{statusMessage}</span>
            <button type="button" className="text-btn" onClick={() => setStatusMessage('')}>
              Đóng
            </button>
          </div>
        )}

        {activeNav === 'overview' ? (
          <>
            {/* TOP AREA: 66% HERO + 34% CAMERA 2x2 */}
            <section className="top-area" aria-label="Tổng quan nhà và camera">
              <section className="hero" aria-label="Sơ đồ nhà tương tác">
                <img className="hero-image" src="/ui/house-hero.webp" alt="Minh họa ngôi nhà thông minh" />
                <div className="weather">
                  <strong className="clock">{clock.time}</strong>
                  <div>{clock.date}</div>
                  <div className="weather-honest">
                    <HugoIcon name="cloud" />
                    <span>Chưa gắn cảm biến thời tiết</span>
                  </div>
                </div>

                {DEFAULT_HOTSPOTS.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    className="hotspot"
                    style={
                      {
                        '--x': `${hs.x}%`,
                        '--y': `${hs.y}%`,
                        '--d': `${hs.diameterPx}px`,
                      } as React.CSSProperties
                    }
                    title={`${hs.label} — Bấm để mở`}
                    aria-label={hs.label}
                    onClick={() => navigate(hs.targetNav, hs.targetSubTab)}
                  >
                    <HugoIcon name={hs.type} />
                  </button>
                ))}
              </section>

              <section className="panel camera-panel">
                <div className="section-head">
                  <h2>
                    <HugoIcon name="camera" />
                    <span>
                      Camera trực tiếp ({configuredCameras.filter((c) => c.status === 'online').length}/{Math.max(configuredCameras.length, discoveredCameras.length)})
                    </span>
                  </h2>
                  <button type="button" className="text-btn" onClick={() => navigate('camera', 'camera')}>
                    Xem tất cả <HugoIcon name="arrow" />
                  </button>
                </div>

                <div className="camera-grid">
                  {cameraSlots.map((slot) => (
                    <button
                      key={slot.title}
                      type="button"
                      className="camera-tile"
                      style={slot.snapshot ? { padding: 0 } : undefined}
                      onClick={() => navigate('camera', 'camera')}
                    >
                      {slot.snapshot ? (
                        <img
                          src={slot.snapshot}
                          alt={slot.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <>
                          <span className="camera-placeholder-icon">
                            <HugoIcon name="camera" />
                          </span>
                          <span className="camera-placeholder-note">{slot.status}</span>
                        </>
                      )}
                      <span className="camera-caption">
                        <i className={`camera-dot ${slot.dotClass}`} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {slot.title}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </section>

            {/* 6 QUICK CONTROL CARDS */}
            <section className="quick-grid" aria-label="Điều khiển nhanh">
              <article className="panel quick gate">
                <div className="quick-head">
                  <span className="tile-icon">
                    <HugoIcon name="gate" />
                  </span>
                  <div>
                    <h3>Cổng chính</h3>
                    <span className="state warn">
                      {isShadowMode ? 'Shadow Mode' : 'Chưa gắn thiết bị'}
                    </span>
                  </div>
                </div>
                <div className="control-row">
                  <button type="button" className="primary" disabled title="Chưa kết nối driver cổng thật">
                    <HugoIcon name="lock" /> Mở cổng
                  </button>
                  <button type="button" className="secondary" disabled title="Chưa kết nối driver cổng thật">
                    <HugoIcon name="lock" /> Đóng cổng
                  </button>
                </div>
              </article>

              <article className="panel quick ac">
                <div className="quick-head">
                  <span className="tile-icon">
                    <HugoIcon name="snow" />
                  </span>
                  <div>
                    <h3>Điều hòa</h3>
                    <span className="state">Chưa cấu hình</span>
                  </div>
                </div>
                <div className="control-row ac-controls">
                  <strong>—°C</strong>
                  <button type="button" className="secondary adjust" disabled aria-label="Giảm nhiệt độ">
                    −
                  </button>
                  <button type="button" className="secondary adjust" disabled aria-label="Tăng nhiệt độ">
                    +
                  </button>
                </div>
              </article>

              <article className="panel quick tv">
                <div className="quick-head">
                  <span className="tile-icon">
                    <HugoIcon name="tv" />
                  </span>
                  <div>
                    <h3>{boxTelemetry?.tv?.name || 'Tivi phòng khách'}</h3>
                    <span className={`state ${boxTelemetry?.tv?.online ? 'good' : ''}`}>
                      {boxTelemetry?.tv
                        ? boxTelemetry.tv.online && boxTelemetry.tv.power_state === 'on'
                          ? 'Đang bật'
                          : 'Đang tắt'
                        : 'Chưa cấu hình'}
                    </span>
                  </div>
                </div>
                <div className="control-row center">
                  <button type="button" className="primary" disabled title="Cần ghép đôi TV để điều khiển">
                    <HugoIcon name="power" /> {boxTelemetry?.tv?.online ? 'Đang kết nối (Chỉ đọc)' : 'Bật tivi'}
                  </button>
                </div>
              </article>

              <article className="panel quick security">
                <button type="button" className="quick-link" onClick={() => navigate('camera', 'security')}>
                  <span className="tile-icon">
                    <HugoIcon name="shield" />
                  </span>
                  <div>
                    <h3>An ninh</h3>
                    <span className={`state ${hasOnlineBox ? 'warn' : ''}`}>
                      {hasOnlineBox ? 'Shadow Mode' : 'Chưa kích hoạt'}
                    </span>
                  </div>
                </button>
              </article>

              <article className="panel quick network">
                <button type="button" className="quick-link" onClick={() => navigate('network', 'network')}>
                  <span className="tile-icon">
                    <HugoIcon name="wifi" />
                  </span>
                  <div>
                    <h3>Mạng Wi-Fi</h3>
                    <span className={`state ${discoveredDevices.length > 0 ? 'good' : ''}`}>
                      {discoveredDevices.length > 0
                        ? `${discoveredDevices.length} thiết bị`
                        : 'Chưa khảo sát'}
                    </span>
                  </div>
                </button>
              </article>

              <article className="panel quick solar">
                <button type="button" className="quick-link" onClick={() => navigate('smart_energy')}>
                  <span className="tile-icon sun">
                    <HugoIcon name="sun" />
                  </span>
                  <div>
                    <h3>Điện mặt trời</h3>
                    <span className={`state ${boxTelemetry?.solar?.online || discoveredSolar.length > 0 ? 'good' : ''}`}>
                      {boxTelemetry?.solar?.online
                        ? boxTelemetry.solar.battery_state
                        : discoveredSolar.length > 0
                          ? `Thấy ${discoveredSolar.length} inverter`
                          : 'Chưa gắn'}
                    </span>
                  </div>
                </button>
                <div className="power-reading">
                  {boxTelemetry?.solar?.online
                    ? `${boxTelemetry.solar.pv_power_kw.toFixed(2).replace('.', ',')} kW`
                    : '— kW'}
                </div>
                <div className="battery">
                  <HugoIcon name="battery" />
                  <div className="battery-track">
                    <i style={{ width: `${boxTelemetry?.solar?.battery_soc ?? 0}%` }} />
                  </div>
                  <strong>
                    {typeof boxTelemetry?.solar?.battery_soc === 'number'
                      ? `${boxTelemetry.solar.battery_soc}%`
                      : '—%'}
                  </strong>
                </div>
              </article>
            </section>

            {/* 3 BOTTOM PANELS: ACTIVITY | ALERTS | SYSTEM HEALTH */}
            <section className="bottom-grid" aria-label="Nhật ký, cảnh báo và tình trạng hệ thống">
              <article className="panel recent">
                <div className="section-head">
                  <h2>
                    <HugoIcon name="history" /> Nhật ký hoạt động gần đây
                  </h2>
                  <button type="button" className="text-btn" onClick={() => navigate('logs')}>
                    Xem chi tiết <HugoIcon name="arrow" />
                  </button>
                </div>
                <div className="activity-list">
                  {hasOnlineBox && primaryBox ? (
                    <>
                      <div className="activity-row">
                        <time className="mono">{clock.time}</time>
                        <span className="svc-ok">
                          <HugoIcon name="check" />
                        </span>
                        <span>
                          {primaryBox.serial} trực tuyến ({primaryBox.os_info || primaryBox.hardware_type})
                        </span>
                      </div>
                      <div className="activity-row">
                        <time className="mono">{clock.time}</time>
                        <span style={{ color: 'var(--accent)' }}>
                          <HugoIcon name="wifi" />
                        </span>
                        <span>Khảo sát LAN chỉ đọc phát hiện {discoveredDevices.length} thiết bị</span>
                      </div>
                      {discoveredCameras.length > 0 && (
                        <div className="activity-row">
                          <time className="mono">{clock.time}</time>
                          <span style={{ color: 'var(--warning)' }}>
                            <HugoIcon name="camera" />
                          </span>
                          <span>Nhận diện {discoveredCameras.length} camera mở cổng RTSP 554</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <p style={{ color: 'var(--muted)', fontSize: 13.5, margin: '8px 0' }}>
                      Chưa có sự kiện thật. Đăng nhập và ghép Hugo Box để bắt đầu ghi nhận hoạt động.
                    </p>
                  )}
                </div>
              </article>

              <article className="panel alerts">
                <div className="section-head">
                  <h2>
                    <HugoIcon name="bell" /> Cảnh báo & Thông báo
                  </h2>
                  <button type="button" className="text-btn" onClick={() => navigate('settings', 'notifications')}>
                    Xem tất cả <HugoIcon name="arrow" />
                  </button>
                </div>
                <div className="alert-list">
                  {!user ? (
                    <button type="button" className="alert-row" onClick={() => setShowAuthModal(true)}>
                      <HugoIcon name="person" />
                      <div>
                        <strong>Chưa đăng nhập tài khoản khách hàng</strong>
                        <small style={{ display: 'block', color: 'var(--text-secondary)' }}>
                          Bấm để đăng nhập bằng số điện thoại và xem dữ liệu thật từ Hugo Box
                        </small>
                      </div>
                    </button>
                  ) : !primaryBox ? (
                    <button type="button" className="alert-row warn" onClick={() => navigate('settings', 'settings')}>
                      <HugoIcon name="settings" />
                      <div>
                        <strong>Chưa ghép Hugo Box cho ngôi nhà</strong>
                        <small style={{ display: 'block', color: 'var(--text-secondary)' }}>
                          Bấm để nhập mã kích hoạt một lần từ HUGO CYBERX
                        </small>
                      </div>
                    </button>
                  ) : (
                    <div className="alert-row">
                      <HugoIcon name="shield" />
                      <div>
                        <strong>Hệ thống đang chạy an toàn ở Shadow Mode</strong>
                        <small style={{ display: 'block', color: 'var(--text-secondary)' }}>
                          Không gửi lệnh điều khiển vật lý trùng lặp khi chưa được chủ nhà xác nhận
                        </small>
                      </div>
                    </div>
                  )}
                </div>
              </article>

              <article className="panel system">
                <div className="section-head">
                  <h2>
                    <HugoIcon name="activity" /> Tình trạng hệ thống
                  </h2>
                  <span className={`pill ${hasOnlineBox ? 'good' : ''}`}>
                    {hasOnlineBox ? 'Ổn định' : 'Chờ kết nối'}
                  </span>
                </div>
                <div className="system-content">
                  <div className="gauges">
                    <div
                      className="gauge"
                      style={{ '--value': `${boxTelemetry?.cpu_percent ?? 0}%` } as React.CSSProperties}
                    >
                      <div>
                        <span>CPU</span>
                        <strong>{typeof boxTelemetry?.cpu_percent === 'number' ? `${boxTelemetry.cpu_percent}%` : '—'}</strong>
                      </div>
                    </div>
                    <div
                      className="gauge"
                      style={{ '--value': `${boxTelemetry?.ram_percent ?? 0}%` } as React.CSSProperties}
                    >
                      <div>
                        <span>RAM</span>
                        <strong>{typeof boxTelemetry?.ram_percent === 'number' ? `${boxTelemetry.ram_percent}%` : '—'}</strong>
                      </div>
                    </div>
                    <div
                      className="gauge"
                      style={{ '--value': `${diskUsedPct ?? 0}%` } as React.CSSProperties}
                    >
                      <div>
                        <span>Ổ đĩa</span>
                        <strong>{diskUsedPct !== null ? `${diskUsedPct}%` : '—'}</strong>
                      </div>
                    </div>
                  </div>
                  <ul className="services">
                    <li className={apiOnline ? 'svc-ok' : 'svc-off'}>
                      <HugoIcon name="check" /> HUGO CLOUD
                    </li>
                    <li className={hasOnlineBox ? 'svc-ok' : 'svc-off'}>
                      <HugoIcon name="check" /> Hugo Box Edge
                    </li>
                    <li className={discoveredDevices.length > 0 ? 'svc-ok' : 'svc-off'}>
                      <HugoIcon name="check" /> Khảo sát LAN
                    </li>
                    <li className={boxTelemetry?.go2rtc_online ? 'svc-ok' : 'svc-off'}>
                      <HugoIcon name="check" /> Camera go2rtc
                    </li>
                  </ul>
                </div>
              </article>
            </section>
          </>
        ) : (
          /* ===== SUBPAGES (All 19 Functions Preserved Cleanly) ===== */
          <section className="subpage">
            <div className="panel" style={{ padding: '16px 20px' }}>
              <div className="section-head" style={{ marginBottom: 6 }}>
                <h2>
                  <HugoIcon name={currentNavDef.icon} /> {currentNavDef.label}
                </h2>
                <button type="button" className="text-btn" onClick={() => navigate('overview')}>
                  ← Về Tổng quan
                </button>
              </div>
              <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)', fontSize: 13.5 }}>
                {currentNavDef.description}
              </p>

              {currentNavDef.subTabs && (
                <div className="subtabs">
                  {currentNavDef.subTabs.map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      className={`subtab ${activeSubTab === st.key ? 'active' : ''}`}
                      onClick={() => setActiveSubTab(st.key)}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeNav === 'camera' && (
              <CameraCenterView
                activeSubTab={activeSubTab}
                go2rtcOnline={Boolean(boxTelemetry?.go2rtc_online)}
                isShadowMode={isShadowMode}
                hasBox={Boolean(primaryBox)}
                configuredCameras={configuredCameras}
                discoveredCameras={discoveredCameras}
                onOpenConnectSingle={(d) => setConnectDevice(d)}
                onBindNvrBatch={handleBindNvrBatch}
                onRemoveCamera={handleRemoveCamera}
                onRefresh={refreshHomeDetail}
              />
            )}

            {activeNav === 'network' && (
              <NetworkDevicesView
                homeId={activeHomeId}
                hasBox={Boolean(primaryBox)}
                scanning={scanning}
                telemetry={boxTelemetry}
                onTriggerScan={handleTriggerScan}
                onRefresh={refreshHomeDetail}
                onConnectDevice={(d) => setConnectDevice(d)}
              />
            )}

            {activeNav === 'smart_energy' && (
              <SolarDetailView
                solar={boxTelemetry?.solar ?? null}
                history={boxTelemetry?.solar_history ?? []}
              />
            )}

            {activeNav === 'hugo_ai' && (
              <HugoAiView
                token={token}
                homeId={activeHomeId}
                homeName={homeDetail?.home.name || ''}
              />
            )}

            {activeNav === 'automation' && (
              <AutomationView
                activeSubTab={activeSubTab}
                hasBox={Boolean(primaryBox)}
                rules={boxTelemetry?.automation_rules ?? []}
                onSaveRule={handleSaveAutomationRule}
                onDeleteRule={handleDeleteAutomationRule}
              />
            )}

            {(activeNav === 'members' || activeNav === 'services' || activeNav === 'logs') && (
              <MembersSupportLogsView
                mode={activeNav}
                activeSubTab={activeSubTab}
                token={token}
                homeId={activeHomeId}
                boxId={primaryBox?.id ?? null}
                isOwner={homeDetail?.membership.role === 'home_owner'}
                entitlements={homeDetail?.entitlements ?? []}
                onStatusMessage={setStatusMessage}
              />
            )}

            {activeNav === 'tv_manager' && (
              <div className="panel" style={{ padding: 20 }}>
                {boxTelemetry?.tv ? (
                  <>
                    <div className="section-head">
                      <h2>
                        <HugoIcon name="tv" /> {boxTelemetry.tv.name}
                      </h2>
                      <span className={`pill ${boxTelemetry.tv.online ? 'good' : ''}`}>
                        {boxTelemetry.tv.online ? 'Trực tuyến (Chỉ đọc)' : 'Ngoại tuyến'}
                      </span>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      Địa chỉ IP: <span className="mono">{boxTelemetry.tv.ip}</span> · Model:{' '}
                      <span className="mono">{boxTelemetry.tv.model}</span> · Trạng thái nguồn:{' '}
                      <strong>{boxTelemetry.tv.power_state}</strong>.
                    </p>
                  </>
                ) : (
                  <>
                    <strong>Chưa phát hiện Smart TV trực tuyến trong mạng LAN</strong>
                    <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: 13.5 }}>
                      Khi Smart TV bật nguồn trên cùng mạng LAN, Hugo Box sẽ tự động nhận diện qua giao thức nội bộ (Samsung :8001 / SSDP).
                    </p>
                  </>
                )}
              </div>
            )}

            {activeNav === 'settings' && activeSubTab === 'integrations' && (
              <IntegrationsView
                token={token}
                homeId={activeHomeId}
                isOwner={homeDetail?.membership.role === 'home_owner'}
                onStatusMessage={setStatusMessage}
              />
            )}

            {activeNav === 'settings' && activeSubTab !== 'integrations' && (
              <div className="panel" style={{ padding: 20, display: 'grid', gap: 18, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                <div>
                  <h3 style={{ marginTop: 0 }}>Giao diện & Hiệu năng</h3>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                    >
                      Đổi sang chế độ {theme === 'dark' ? 'Sáng' : 'Tối'}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setLightweightMode((v) => !v)}
                    >
                      Chế độ nhẹ: {lightweightMode ? 'Đang bật' : 'Đang tắt'}
                    </button>
                    {user && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          localStorage.removeItem(TOKEN_KEY);
                          setToken(null);
                        }}
                      >
                        Đăng xuất
                      </button>
                    )}
                  </div>
                </div>

                {user && (
                  <div>
                    <h3 style={{ marginTop: 0 }}>Tạo ngôi nhà mới</h3>
                    <form onSubmit={handleCreateHome}>
                      <div className="field">
                        <label htmlFor="new-home">Tên ngôi nhà</label>
                        <input
                          id="new-home"
                          placeholder="Ví dụ: Nhà Bình Phước"
                          value={newHomeName}
                          onChange={(e) => setNewHomeName(e.target.value)}
                          required
                        />
                      </div>
                      <button type="submit" className="primary">
                        Tạo ngôi nhà
                      </button>
                    </form>
                  </div>
                )}

                {user && activeHomeId && (
                  <div>
                    <h3 style={{ marginTop: 0 }}>Ghép Hugo Box (Mã kích hoạt 1 lần)</h3>
                    <form onSubmit={handleActivateBox}>
                      <div className="field">
                        <label htmlFor="act-code">Mã kích hoạt từ HUGO CYBERX</label>
                        <input
                          id="act-code"
                          className="mono"
                          placeholder="HUGO-XXXXXXXXXXXX"
                          value={activationCode}
                          onChange={(e) => setActivationCode(e.target.value)}
                          required
                        />
                      </div>
                      <button type="submit" className="primary">
                        Kích hoạt Hugo Box
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {(activeNav === 'smart_gate' || activeNav === 'smart_ac') && (
              <div className="panel" style={{ padding: 20 }}>
                <strong>
                  {activeNav === 'smart_gate'
                    ? 'Cổng thông minh — Chế độ Shadow Mode (Chưa gắn bộ điều khiển cổng thật)'
                    : 'Điều hòa thông minh — Chưa gắn điều hòa Wi-Fi / IR Gateway'}
                </strong>
                <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  HUGO SMART HOME AI chỉ mở nút điều khiển vật lý sau khi thiết bị được kết nối xác thực và chủ nhà tắt Shadow Mode. Không hiển thị dữ liệu giả lập.
                </p>
              </div>
            )}
          </section>
        )}
      </main>

      {/* ===== AUTH MODAL ===== */}
      {showAuthModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Đăng nhập">
          <div className="modal-card">
            <div className="section-head">
              <h2>{authTab === 'login' ? 'Đăng nhập HUGO SMART HOME AI' : 'Đăng ký tài khoản'}</h2>
              <button type="button" className="text-btn" onClick={() => setShowAuthModal(false)}>
                Đóng
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                className={authTab === 'login' ? 'primary' : 'secondary'}
                style={{ flex: 1 }}
                onClick={() => setAuthTab('login')}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                className={authTab === 'register' ? 'primary' : 'secondary'}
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
                  placeholder="0900000001"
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
                      placeholder="Tên chủ nhà"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="auth-otp">Mã OTP</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        id="auth-otp"
                        className="mono"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        style={{ flex: 1 }}
                        required
                      />
                      <button type="button" className="secondary" onClick={handleRequestOtp}>
                        Lấy OTP
                      </button>
                    </div>
                  </div>
                  {devOtpHint && <p style={{ margin: '0 0 10px', color: 'var(--accent)', fontSize: 12.5 }}>{devOtpHint}</p>}
                </>
              )}

              <div className="field">
                <label htmlFor="auth-pass">Mật khẩu</label>
                <input
                  id="auth-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>

              {authError && <p style={{ color: 'var(--danger)', fontSize: 13, margin: '0 0 10px' }}>{authError}</p>}

              <button type="submit" className="primary" style={{ width: '100%' }}>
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

      {connectDevice && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Kết nối thiết bị">
          <div className="modal-card">
            <div className="section-head">
              <h2>Kết nối thiết bị {connectDevice.ip}</h2>
              <button type="button" className="text-btn" onClick={() => setConnectDevice(null)}>
                Đóng
              </button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
              Loại: <strong>{connectDevice.category}</strong> · Driver:{' '}
              <span className="mono">{connectDevice.suggested_driver || 'generic'}</span>
            </p>

            {connectDevice.category === 'camera' && primaryBox ? (
              <form onSubmit={handleConnectCamera}>
                <div className="field">
                  <label htmlFor="cam-name">Tên camera hiển thị</label>
                  <input
                    id="cam-name"
                    placeholder={`Ví dụ: Cổng chính (${connectDevice.ip})`}
                    value={camName}
                    onChange={(e) => setCamName(e.target.value)}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.6fr', gap: 10 }}>
                  <div className="field">
                    <label htmlFor="cam-vendor">Hãng / Loại</label>
                    <select id="cam-vendor" value={camVendor} onChange={(e) => setCamVendor(e.target.value)}>
                      <option value="dahua_nvr">Đầu ghi Dahua NVR</option>
                      <option value="dahua_ipc">Camera Dahua / Imou</option>
                      <option value="hikvision">Camera / Đầu ghi Hikvision</option>
                      <option value="onvif">ONVIF / RTSP chuẩn</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="cam-ch">Kênh</label>
                    <input
                      id="cam-ch"
                      type="number"
                      min={1}
                      max={16}
                      value={camChannel}
                      onChange={(e) => setCamChannel(Number(e.target.value) || 1)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="cam-user">Tài khoản RTSP (ưu tiên quyền chỉ đọc)</label>
                  <input id="cam-user" value={camUser} onChange={(e) => setCamUser(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="cam-pass">Mật khẩu (chuyển thẳng xuống Hugo Box, không lưu trên Cloud)</label>
                  <input
                    id="cam-pass"
                    type="password"
                    value={camPass}
                    onChange={(e) => setCamPass(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="secondary" onClick={() => setConnectDevice(null)}>
                    Hủy
                  </button>
                  <button type="submit" className="primary" disabled={connecting}>
                    {connecting ? 'Đang gửi xuống Box...' : 'Kết nối & Xác minh go2rtc'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--muted)' }}>
                  Theo chính sách bảo mật HUGO SMART HOME AI, hệ thống <strong>không tự dò mật khẩu mặc định</strong>.
                  {connectDevice.category === 'router' || connectDevice.category === 'network_or_iot'
                    ? ' Để đọc danh sách thiết bị theo AP và roaming, cần cấu hình tài khoản chỉ đọc (SNMPv3 hoặc API Router/AP) trên Hugo Box.'
                    : ' Thiết bị này cần thông tin xác thực hợp lệ từ chủ nhà trên Hugo Box.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="primary" onClick={() => setConnectDevice(null)}>
                    Đã hiểu
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
