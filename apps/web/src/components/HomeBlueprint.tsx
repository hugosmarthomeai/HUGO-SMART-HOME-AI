import { Cpu, Shield, Wifi, Camera, DoorOpen, Zap } from 'lucide-react';
import type { DiscoveredLanDevice } from '../api';

interface Props {
  homeName: string;
  boxCount: number;
  boxOnline: boolean;
  shadowMode: boolean;
  lightweightMode: boolean;
  discoveredDevices: DiscoveredLanDevice[];
  onSelectModule: (key: string) => void;
}

export function HomeBlueprint({
  homeName,
  boxCount,
  boxOnline,
  shadowMode,
  lightweightMode,
  discoveredDevices,
  onSelectModule,
}: Props) {
  const camCount = discoveredDevices.filter((d) => d.category === 'camera').length;
  const solarCount = discoveredDevices.filter((d) => d.category === 'solar_inverter').length;

  const zones = [
    { key: 'smart_gate', label: 'Cổng chính', status: 'Chưa gắn thiết bị', active: false, icon: DoorOpen, x: 34, y: 182 },
    {
      key: 'camera',
      label: 'Camera an ninh',
      status: camCount > 0 ? `${camCount} camera LAN` : 'Chưa cấu hình',
      active: camCount > 0,
      icon: Camera,
      x: 162,
      y: 62,
    },
    {
      key: 'network',
      label: 'Hugo Box & Mạng',
      status:
        boxCount === 0
          ? 'Chưa kích hoạt Box'
          : boxOnline
            ? `${discoveredDevices.length} thiết bị LAN`
            : 'Chờ kết nối Box',
      active: boxOnline,
      icon: Wifi,
      x: 345,
      y: 122,
    },
    {
      key: 'security',
      label: 'An ninh tổng',
      status: shadowMode ? 'Shadow Mode' : 'Đang bảo vệ',
      active: boxOnline,
      icon: Shield,
      x: 472,
      y: 62,
    },
    {
      key: 'smart_energy',
      label: 'Điện năng',
      status: solarCount > 0 ? `${solarCount} inverter LAN` : 'Module chưa bật',
      active: solarCount > 0,
      icon: Zap,
      x: 472,
      y: 184,
    },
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
              <Icon size={18} color={z.active ? 'var(--accent-cyan)' : undefined} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{z.label}</div>
                <div style={{ fontSize: 12, color: z.active ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>{z.status}</div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', background: 'rgba(4, 14, 34, 0.72)', border: '1px solid var(--border-subtle)' }}>
      <svg viewBox="0 0 640 250" width="100%" style={{ display: 'block', maxHeight: 264 }} role="img" aria-label={`Sơ đồ tương tác ${homeName}`}>
        <defs>
          <pattern id="hugoGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(0,216,255,0.09)" strokeWidth="1" />
          </pattern>
          <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,216,255,0.34)" />
            <stop offset="100%" stopColor="rgba(0,216,255,0)" />
          </radialGradient>
        </defs>
        <rect width="640" height="250" fill="url(#hugoGrid)" />
        <circle cx="320" cy="128" r="95" fill="url(#coreGlow)" />
        {/* Holographic isometric house wireframe */}
        <polygon
          points="126,105 320,26 514,105 514,218 126,218"
          fill="rgba(0,216,255,0.06)"
          stroke="rgba(0,216,255,0.58)"
          strokeWidth="1.6"
        />
        <line x1="255" y1="78" x2="255" y2="218" stroke="rgba(212,225,240,0.22)" strokeDasharray="4 4" />
        <line x1="415" y1="78" x2="415" y2="218" stroke="rgba(212,225,240,0.22)" strokeDasharray="4 4" />
        {/* Gate perimeter */}
        <rect x="24" y="162" width="90" height="56" rx="8" fill="rgba(0,216,255,0.05)" stroke="rgba(212,225,240,0.34)" />
        {/* Central HUGO AI Core node */}
        <circle cx="320" cy="128" r="27" fill="rgba(6,22,52,0.92)" stroke="#00D8FF" strokeWidth="1.8" />
        <text x="320" y="132" textAnchor="middle" fill="#00D8FF" fontSize="10.5" fontWeight="700">
          HUGO AI
        </text>
        {/* Interactive zone pins */}
        {zones.map((z) => (
          <g key={z.key} onClick={() => onSelectModule(z.key)} style={{ cursor: 'pointer' }}>
            <line
              x1="320"
              y1="128"
              x2={z.x + 56}
              y2={z.y + 3}
              stroke={z.active ? 'rgba(0,216,255,0.55)' : 'rgba(200,214,229,0.22)'}
              strokeWidth={z.active ? '1.4' : '1'}
            />
            <rect
              x={z.x - 10}
              y={z.y - 16}
              width="136"
              height="40"
              rx="9"
              fill="rgba(7, 20, 46, 0.92)"
              stroke={z.active ? 'rgba(0,216,255,0.68)' : 'rgba(0,216,255,0.25)'}
              strokeWidth="1.2"
            />
            <text x={z.x + 2} y={z.y + 1} fill="#F1F6FF" fontSize="11" fontWeight="600">
              {z.label}
            </text>
            <text x={z.x + 2} y={z.y + 16} fill={z.active ? '#00D8FF' : '#7E98BA'} fontSize="9.8" fontWeight={z.active ? '600' : '400'}>
              {z.status}
            </text>
          </g>
        ))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Cpu size={14} color="var(--accent-cyan)" /> Bấm vào từng khu vực để xem dữ liệu thực tế từ Hugo Box
        </span>
        <span className="mono">{homeName}</span>
      </div>
    </div>
  );
}
