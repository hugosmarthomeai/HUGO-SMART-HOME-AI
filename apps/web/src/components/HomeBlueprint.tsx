import { Cpu, Shield, Wifi, Camera, DoorOpen, Zap } from 'lucide-react';

interface Props {
  homeName: string;
  boxCount: number;
  boxOnline: boolean;
  shadowMode: boolean;
  lightweightMode: boolean;
  onSelectModule: (key: string) => void;
}

export function HomeBlueprint({
  homeName,
  boxCount,
  boxOnline,
  shadowMode,
  lightweightMode,
  onSelectModule,
}: Props) {
  const zones = [
    { key: 'smart_gate', label: 'Cổng chính', status: 'Chưa gắn thiết bị', icon: DoorOpen, x: 42, y: 180 },
    { key: 'camera', label: 'Camera an ninh', status: 'Chưa cấu hình', icon: Camera, x: 180, y: 64 },
    { key: 'network', label: 'Hugo Box & Mạng', status: boxCount === 0 ? 'Chưa kích hoạt Box' : boxOnline ? 'Trực tuyến' : 'Chờ kết nối Box', icon: Wifi, x: 340, y: 120 },
    { key: 'security', label: 'An ninh tổng', status: shadowMode ? 'Shadow Mode' : 'Chờ kích hoạt', icon: Shield, x: 490, y: 68 },
    { key: 'smart_energy', label: 'Điện năng', status: 'Module chưa bật', icon: Zap, x: 495, y: 185 },
  ];

  if (lightweightMode) {
    return (
      <div className="grid-3">
        {zones.map((z) => {
          const Icon = z.icon;
          return (
            <button
              key={z.key}
              type="button"
              onClick={() => onSelectModule(z.key)}
              className="btn"
              style={{ justifyContent: 'flex-start', padding: '12px 14px', textAlign: 'left' }}
            >
              <Icon size={18} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{z.label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{z.status}</div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)' }}>
      <svg viewBox="0 0 640 250" width="100%" style={{ display: 'block', maxHeight: 260 }} role="img" aria-label={`Sơ đồ tương tác ${homeName}`}>
        <defs>
          <pattern id="hugoGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(0,212,255,0.08)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="640" height="250" fill="url(#hugoGrid)" />
        {/* Architectural isometric house silhouette */}
        <polygon
          points="120,105 320,30 520,105 520,215 120,215"
          fill="rgba(0,212,255,0.05)"
          stroke="rgba(0,212,255,0.42)"
          strokeWidth="1.5"
        />
        <line x1="255" y1="80" x2="255" y2="215" stroke="rgba(200,214,229,0.22)" strokeDasharray="4 4" />
        <line x1="415" y1="80" x2="415" y2="215" stroke="rgba(200,214,229,0.22)" strokeDasharray="4 4" />
        {/* Gate perimeter */}
        <rect x="28" y="160" width="84" height="55" rx="6" fill="rgba(0,212,255,0.04)" stroke="rgba(200,214,229,0.3)" />
        {/* Central Hugo AI Core node */}
        <circle cx="320" cy="128" r="24" fill="rgba(0,212,255,0.14)" stroke="#00D4FF" strokeWidth="1.5" />
        <text x="320" y="132" textAnchor="middle" fill="#00D4FF" fontSize="11" fontWeight="700">
          HUGO AI
        </text>
        {/* Interactive zone pins */}
        {zones.map((z) => (
          <g key={z.key} onClick={() => onSelectModule(z.key)} style={{ cursor: 'pointer' }}>
            <line x1="320" y1="128" x2={z.x + 28} y2={z.y} stroke="rgba(0,212,255,0.22)" strokeWidth="1" />
            <rect
              x={z.x - 16}
              y={z.y - 16}
              width="124"
              height="38"
              rx="8"
              fill="var(--bg-surface)"
              stroke="rgba(0,212,255,0.32)"
            />
            <text x={z.x - 6} y={z.y} fill="var(--text-primary)" fontSize="11" fontWeight="600">
              {z.label}
            </text>
            <text x={z.x - 6} y={z.y + 14} fill="var(--text-muted)" fontSize="9.5">
              {z.status}
            </text>
          </g>
        ))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Cpu size={14} /> Sơ đồ trực quan: bấm vào từng khu vực để mở module tương ứng
        </span>
        <span className="mono">{homeName}</span>
      </div>
    </div>
  );
}
