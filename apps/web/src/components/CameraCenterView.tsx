import { useState } from 'react';
import { type ConfiguredCamera, type DiscoveredLanDevice } from '../api';
import { HugoIcon } from './HugoIcon';

interface Props {
  activeSubTab: string;
  go2rtcOnline: boolean;
  isShadowMode: boolean;
  hasBox: boolean;
  configuredCameras: ConfiguredCamera[];
  discoveredCameras: DiscoveredLanDevice[];
  onOpenConnectSingle: (device: DiscoveredLanDevice) => void;
  onBindNvrBatch: (payload: {
    ip: string;
    vendor: string;
    username: string;
    password: string;
    start_channel: number;
    end_channel: number;
    name_prefix: string;
  }) => Promise<void>;
  onRemoveCamera: (cameraId: string) => Promise<void>;
  onRefresh: () => void;
}

export function CameraCenterView({
  activeSubTab,
  go2rtcOnline,
  isShadowMode,
  hasBox,
  configuredCameras,
  discoveredCameras,
  onOpenConnectSingle,
  onBindNvrBatch,
  onRemoveCamera,
  onRefresh,
}: Props) {
  const [gridCols, setGridCols] = useState<1 | 2 | 3 | 4>(2);
  const [fullscreenCam, setFullscreenCam] = useState<ConfiguredCamera | null>(null);
  const [showNvrModal, setShowNvrModal] = useState(false);
  const [nvrIp, setNvrIp] = useState(() => discoveredCameras[0]?.ip || '');
  const [nvrVendor, setNvrVendor] = useState('dahua_nvr');
  const [nvrUser, setNvrUser] = useState('admin');
  const [nvrPass, setNvrPass] = useState('');
  const [nvrStart, setNvrStart] = useState(1);
  const [nvrEnd, setNvrEnd] = useState(8);
  const [nvrPrefix, setNvrPrefix] = useState('Camera');
  const [busy, setBusy] = useState(false);

  if (activeSubTab === 'security') {
    const onlineCount = configuredCameras.filter((c) => c.status === 'online').length;
    return (
      <div style={{ display: 'grid', gap: 14 }}>
        <div className="panel" style={{ padding: 18 }}>
          <div className="section-head">
            <h2>
              <HugoIcon name="shield" /> Trung tâm An ninh & Cảnh báo
            </h2>
            <span className={`pill ${isShadowMode ? 'warn' : 'good'}`}>
              {isShadowMode ? 'Shadow Mode (Chỉ giám sát)' : 'Bảo vệ chủ động'}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginTop: 12 }}>
            <div className="panel" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Camera trực tuyến</div>
              <strong style={{ fontSize: 22, display: 'block', marginTop: 4 }}>
                {onlineCount} / {configuredCameras.length}
              </strong>
              <small style={{ color: 'var(--text-secondary)' }}>Luồng xác minh từ go2rtc</small>
            </div>
            <div className="panel" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Chống cảnh báo trùng</div>
              <strong style={{ fontSize: 22, display: 'block', marginTop: 4 }}>Cooldown 60s</strong>
              <small style={{ color: 'var(--text-secondary)' }}>Ưu tiên AI có sẵn trên camera/NVR</small>
            </div>
            <div className="panel" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Lưu trữ sự kiện</div>
              <strong style={{ fontSize: 22, display: 'block', marginTop: 4 }}>Google Drive</strong>
              <small style={{ color: 'var(--text-secondary)' }}>Chưa liên kết OAuth (ảnh & clip sự kiện)</small>
            </div>
          </div>
          <p style={{ margin: '14px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Hệ thống đang giữ nguyên trạng thái <strong>Shadow Mode</strong> trong thời gian thử nghiệm song song để không gửi cảnh báo trùng lặp với Hugo Server cũ.
          </p>
        </div>
      </div>
    );
  }

  const handleNvrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nvrIp.trim()) return;
    setBusy(true);
    try {
      await onBindNvrBatch({
        ip: nvrIp.trim(),
        vendor: nvrVendor,
        username: nvrUser.trim(),
        password: nvrPass,
        start_channel: nvrStart,
        end_channel: nvrEnd,
        name_prefix: nvrPrefix.trim() || 'Camera',
      });
      setNvrPass('');
      setShowNvrModal(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* TOOLBAR */}
      <div className="panel" style={{ padding: 16 }}>
        <div className="section-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2>
              <HugoIcon name="camera" /> Camera Center ({configuredCameras.filter((c) => c.status === 'online').length}/{configuredCameras.length} trực tuyến)
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
              go2rtc:{' '}
              <strong style={{ color: go2rtcOnline ? 'var(--success)' : 'var(--warning)' }}>
                {go2rtcOnline ? 'Đang chạy' : 'Chưa trực tuyến'}
              </strong>{' '}
              · Substream ưu tiên khi xem lưới nhiều camera
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 4 }}>
              {([
                [1, '1 cam'],
                [2, '4 cam'],
                [3, '9 cam'],
                [4, '16 cam'],
              ] as const).map(([cols, label]) => (
                <button
                  key={cols}
                  type="button"
                  className={gridCols === cols ? 'primary' : 'secondary'}
                  style={{ padding: '6px 10px', fontSize: 12 }}
                  onClick={() => setGridCols(cols)}
                >
                  {label}
                </button>
              ))}
            </div>
            {hasBox && (
              <button type="button" className="primary" onClick={() => setShowNvrModal(true)}>
                + Thêm nhanh đầu ghi NVR (1→8)
              </button>
            )}
            <button type="button" className="secondary" onClick={onRefresh}>
              Làm mới ảnh
            </button>
          </div>
        </div>
      </div>

      {/* LIVE CAMERA WALL */}
      {configuredCameras.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          }}
        >
          {configuredCameras.map((cam) => (
            <div key={cam.id} className="panel" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <button
                type="button"
                className="camera-tile"
                style={{
                  width: '100%',
                  aspectRatio: '16 / 9',
                  padding: cam.snapshot ? 0 : 12,
                  borderRadius: 0,
                  border: 'none',
                }}
                onClick={() => setFullscreenCam(cam)}
                title="Bấm để xem toàn màn hình"
              >
                {cam.snapshot ? (
                  <img
                    src={cam.snapshot}
                    alt={cam.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <>
                    <span className="camera-placeholder-icon">
                      <HugoIcon name="camera" />
                    </span>
                    <span className="camera-placeholder-note">
                      {cam.error || `Trạng thái: ${cam.status}`}
                    </span>
                  </>
                )}
                <span className="camera-caption">
                  <i className={`camera-dot ${cam.status === 'online' ? 'live' : 'lan'}`} />
                  <span>{cam.name}</span>
                </span>
              </button>
              <div
                style={{
                  padding: '8px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                <span className="mono">
                  {cam.ip} · Kênh {cam.channel} ({cam.vendor})
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="secondary"
                    style={{ padding: '4px 8px', fontSize: 11.5 }}
                    onClick={() => setFullscreenCam(cam)}
                  >
                    Phóng to
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    style={{ padding: '4px 8px', fontSize: 11.5, color: 'var(--danger)' }}
                    onClick={() => onRemoveCamera(cam.id)}
                  >
                    Xóa
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel" style={{ padding: 20 }}>
          <strong>Chưa có camera nào được nạp vào go2rtc</strong>
          <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Bấm <strong>+ Thêm nhanh đầu ghi NVR (1→8)</strong> ở trên hoặc chọn từng camera phát hiện trên LAN ở danh sách bên dưới để nhập tài khoản RTSP.
          </p>
        </div>
      )}

      {/* DISCOVERED LAN CAMERAS */}
      <div className="panel" style={{ padding: 16 }}>
        <div className="section-head">
          <h2>Camera / Đầu ghi phát hiện trên mạng LAN ({discoveredCameras.length})</h2>
        </div>
        {discoveredCameras.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Địa chỉ IP</th>
                  <th>Gợi ý thiết bị</th>
                  <th>Cổng mở</th>
                  <th>Kết nối</th>
                </tr>
              </thead>
              <tbody>
                {discoveredCameras.map((d) => (
                  <tr key={d.ip}>
                    <td className="mono">{d.ip}</td>
                    <td>{d.hint || 'Thiết bị hỗ trợ RTSP 554'}</td>
                    <td className="mono">{d.open_ports.join(', ') || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="secondary"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => onOpenConnectSingle(d)}
                      >
                        Thêm 1 kênh
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            Chưa phát hiện thiết bị mở cổng RTSP 554. Vào mục Mạng & Thiết bị và bấm Quét mạng ngay.
          </p>
        )}
      </div>

      {/* FULLSCREEN CAMERA MODAL */}
      {fullscreenCam && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setFullscreenCam(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: 960, width: '94vw', padding: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="section-head">
              <h2>
                {fullscreenCam.name} ({fullscreenCam.ip} · Kênh {fullscreenCam.channel})
              </h2>
              <button type="button" className="text-btn" onClick={() => setFullscreenCam(null)}>
                Đóng
              </button>
            </div>
            {fullscreenCam.snapshot ? (
              <img
                src={fullscreenCam.snapshot}
                alt={fullscreenCam.name}
                style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain', borderRadius: 10, background: '#000' }}
              />
            ) : (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
                {fullscreenCam.error || 'Chưa lấy được khung hình từ go2rtc.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BATCH NVR MODAL */}
      {showNvrModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Thêm đầu ghi NVR nhiều kênh">
          <div className="modal-card">
            <div className="section-head">
              <h2>Thêm nhanh đầu ghi NVR nhiều kênh</h2>
              <button type="button" className="text-btn" onClick={() => setShowNvrModal(false)}>
                Đóng
              </button>
            </div>
            <form onSubmit={handleNvrSubmit}>
              <div className="field">
                <label htmlFor="nvr-ip">Địa chỉ IP đầu ghi NVR</label>
                <input
                  id="nvr-ip"
                  className="mono"
                  placeholder="Ví dụ: 192.168.1.250"
                  value={nvrIp}
                  onChange={(e) => setNvrIp(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label htmlFor="nvr-vendor">Hãng đầu ghi</label>
                  <select id="nvr-vendor" value={nvrVendor} onChange={(e) => setNvrVendor(e.target.value)}>
                    <option value="dahua_nvr">Dahua NVR (khuyến nghị)</option>
                    <option value="hikvision">Hikvision NVR</option>
                    <option value="onvif">ONVIF / RTSP chuẩn</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="nvr-prefix">Tiền tố tên camera</label>
                  <input id="nvr-prefix" value={nvrPrefix} onChange={(e) => setNvrPrefix(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label htmlFor="nvr-start">Từ kênh</label>
                  <input
                    id="nvr-start"
                    type="number"
                    min={1}
                    max={16}
                    value={nvrStart}
                    onChange={(e) => setNvrStart(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nvr-end">Đến kênh</label>
                  <input
                    id="nvr-end"
                    type="number"
                    min={1}
                    max={16}
                    value={nvrEnd}
                    onChange={(e) => setNvrEnd(Number(e.target.value) || 8)}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="nvr-user">Tài khoản RTSP</label>
                <input id="nvr-user" value={nvrUser} onChange={(e) => setNvrUser(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="nvr-pass">Mật khẩu (chuyển thẳng xuống Hugo Box, không lưu Cloud)</label>
                <input
                  id="nvr-pass"
                  type="password"
                  value={nvrPass}
                  onChange={(e) => setNvrPass(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="secondary" onClick={() => setShowNvrModal(false)}>
                  Hủy
                </button>
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? 'Đang gửi xuống Box...' : `Nạp kênh ${nvrStart} → ${nvrEnd}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
