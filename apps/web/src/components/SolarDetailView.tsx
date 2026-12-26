import { type SolarHistoryPoint, type SolarSnapshot } from '../api';
import { HugoIcon } from './HugoIcon';

interface Props {
  solar: SolarSnapshot | null;
  history: SolarHistoryPoint[];
}

export function SolarDetailView({ solar, history }: Props) {
  const maxLoad = Math.max(500, ...history.map((p) => p.load_w || 0));
  const maxPv = Math.max(1, ...history.map((p) => p.pv_kw || 0));

  const buildPolyline = (values: number[], maxVal: number) => {
    if (values.length === 0) return '';
    const w = 640;
    const h = 150;
    return values
      .map((v, i) => {
        const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * (w - 20) + 10;
        const y = h - 12 - (Math.max(0, v) / maxVal) * (h - 24);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {solar?.online ? (
        <>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Công suất mặt trời (PV)</div>
              <strong style={{ fontSize: 28, color: '#fbbf24', display: 'block', marginTop: 6 }}>
                {solar.pv_power_kw.toFixed(2).replace('.', ',')} kW
              </strong>
              <small style={{ color: 'var(--text-secondary)' }}>{solar.pv_power_w} W tức thời</small>
            </div>

            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Pin lưu trữ (SOC)</div>
              <strong style={{ fontSize: 28, color: 'var(--success)', display: 'block', marginTop: 6 }}>
                {typeof solar.battery_soc === 'number' ? `${solar.battery_soc}%` : '—'}
              </strong>
              <small style={{ color: 'var(--text-secondary)' }}>
                {solar.battery_state} ({Math.abs(solar.battery_power_w)} W)
              </small>
            </div>

            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Tải tiêu thụ trong nhà</div>
              <strong style={{ fontSize: 28, color: 'var(--accent)', display: 'block', marginTop: 6 }}>
                {solar.load_power_w} W
              </strong>
              <small style={{ color: 'var(--text-secondary)' }}>
                {(solar.load_power_w / 1000).toFixed(2).replace('.', ',')} kW đang dùng
              </small>
            </div>

            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Biến tần (Solarman V5)</div>
              <strong className="mono" style={{ fontSize: 18, display: 'block', marginTop: 8 }}>
                {solar.ip}
              </strong>
              <small className="mono" style={{ color: 'var(--text-secondary)' }}>
                Serial: {solar.logger_serial} · Chỉ đọc Modbus FC 0x03
              </small>
            </div>
          </div>

          <div className="panel" style={{ padding: 18 }}>
            <div className="section-head">
              <h2>
                <HugoIcon name="sun" /> Biểu đồ công suất thực tế (chu kỳ 5 phút · {history.length} điểm)
              </h2>
              <div style={{ display: 'flex', gap: 14, fontSize: 12 }}>
                <span style={{ color: '#fbbf24' }}>● PV (kW)</span>
                <span style={{ color: 'var(--accent)' }}>● Tải nhà (W)</span>
                <span style={{ color: 'var(--success)' }}>● Pin SOC (%)</span>
              </div>
            </div>

            {history.length >= 2 ? (
              <svg
                viewBox="0 0 640 160"
                style={{ width: '100%', height: 180, display: 'block', marginTop: 8 }}
                role="img"
                aria-label="Biểu đồ điện năng thực tế"
              >
                <line x1="10" y1="148" x2="630" y2="148" stroke="rgba(148,163,184,0.25)" />
                <line x1="10" y1="80" x2="630" y2="80" stroke="rgba(148,163,184,0.14)" strokeDasharray="4 4" />
                <polyline
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2.4"
                  points={buildPolyline(history.map((p) => p.pv_kw), maxPv)}
                />
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.4"
                  points={buildPolyline(history.map((p) => p.load_w), maxLoad)}
                />
                <polyline
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  points={buildPolyline(history.map((p) => p.soc ?? 0), 100)}
                />
              </svg>
            ) : (
              <p style={{ margin: '10px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Hugo Box vừa khởi động nên mới ghi nhận {history.length} mốc thời gian. Biểu đồ sẽ tự động vẽ nối tiếp sau mỗi 5 phút đọc dữ liệu thật từ inverter.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="panel" style={{ padding: 20 }}>
          <strong>Chưa nhận được dữ liệu thật từ biến tần điện mặt trời</strong>
          <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: 13.5 }}>
            Hugo Box tự động dò logger Solarman V5 qua UDP 48899 và đọc chỉ số Modbus FC 0x03 mà không cần mật khẩu. Hãy kiểm tra biến tần đang cùng mạng LAN với Hugo Box.
          </p>
        </div>
      )}
    </div>
  );
}
