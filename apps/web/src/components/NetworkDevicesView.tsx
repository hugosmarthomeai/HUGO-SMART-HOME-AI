import { useMemo, useState } from 'react';
import { type BoxTelemetry, type DiscoveredLanDevice } from '../api';
import { HugoIcon } from './HugoIcon';

type SystemGroupKey = 'all' | 'network_infra' | 'camera' | 'solar' | 'tv' | 'client' | 'iot';

const GROUP_META: Array<{ key: SystemGroupKey; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'network_infra', label: 'Hạ tầng mạng (Router/AP)' },
  { key: 'camera', label: 'Camera & Đầu ghi' },
  { key: 'solar', label: 'Điện năng (Solar)' },
  { key: 'tv', label: 'Tivi & Giải trí' },
  { key: 'client', label: 'Điện thoại & Máy tính' },
  { key: 'iot', label: 'Thiết bị IoT khác' },
];

export function classifySystemGroup(d: DiscoveredLanDevice): SystemGroupKey {
  const cat = (d.category || '').toLowerCase();
  if (cat === 'router' || cat === 'ap' || cat === 'switch' || cat === 'hugo_box') return 'network_infra';
  if (cat === 'camera' || cat === 'nvr') return 'camera';
  if (cat === 'solar_inverter') return 'solar';
  if (cat === 'smart_tv' || cat === 'media') return 'tv';
  if (cat === 'lan_host' || cat === 'phone' || cat === 'computer') return 'client';
  return 'iot';
}

interface CustomTag {
  label: string;
  room: string;
}

interface Props {
  homeId: string;
  hasBox: boolean;
  scanning: boolean;
  telemetry: BoxTelemetry | null;
  onTriggerScan: () => void;
  onRefresh: () => void;
  onConnectDevice: (d: DiscoveredLanDevice) => void;
}

export function NetworkDevicesView({
  homeId,
  hasBox,
  scanning,
  telemetry,
  onTriggerScan,
  onRefresh,
  onConnectDevice,
}: Props) {
  const storageKey = `hugo_device_tags_${homeId || 'default'}`;
  const [group, setGroup] = useState<SystemGroupKey>('all');
  const [query, setQuery] = useState('');
  const [editingIp, setEditingIp] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [tags, setTags] = useState<Record<string, CustomTag>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '{}') as Record<string, CustomTag>;
    } catch {
      return {};
    }
  });

  const devices = telemetry?.discovered_devices ?? [];

  const counts = useMemo(() => {
    const map: Record<SystemGroupKey, number> = {
      all: devices.length,
      network_infra: 0,
      camera: 0,
      solar: 0,
      tv: 0,
      client: 0,
      iot: 0,
    };
    for (const d of devices) {
      map[classifySystemGroup(d)] += 1;
    }
    return map;
  }, [devices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((d) => {
      if (group !== 'all' && classifySystemGroup(d) !== group) return false;
      if (!q) return true;
      const custom = tags[d.ip];
      return (
        d.ip.toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        (d.hint || '').toLowerCase().includes(q) ||
        (custom?.label || '').toLowerCase().includes(q) ||
        (custom?.room || '').toLowerCase().includes(q)
      );
    });
  }, [devices, group, query, tags]);

  const saveTag = (ip: string) => {
    const next = { ...tags, [ip]: { label: editLabel.trim(), room: editRoom.trim() } };
    setTags(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    setEditingIp(null);
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="panel" style={{ padding: 16 }}>
        <div className="section-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2>
              <HugoIcon name="network" /> Phân luồng thiết bị theo hệ ({devices.length} thiết bị LAN thật)
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
              Dải mạng: <span className="mono">{telemetry?.subnet_cidr || 'Đang chờ Hugo Box quét'}</span>
              {telemetry?.scanned_at
                ? ` · Quét gần nhất: ${new Date(telemetry.scanned_at).toLocaleTimeString('vi-VN')}`
                : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {hasBox && (
              <button type="button" className="primary" onClick={onTriggerScan} disabled={scanning}>
                {scanning ? 'Đang quét toàn mạng...' : 'Quét mạng ngay'}
              </button>
            )}
            <button type="button" className="secondary" onClick={onRefresh}>
              Làm mới
            </button>
          </div>
        </div>

        {/* 6 SYSTEM CATEGORY TABS */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {GROUP_META.map((g) => (
            <button
              key={g.key}
              type="button"
              className={`subtab ${group === g.key ? 'active' : ''}`}
              onClick={() => setGroup(g.key)}
            >
              {g.label} ({counts[g.key]})
            </button>
          ))}
        </div>

        {/* SEARCH */}
        <div style={{ marginTop: 12 }}>
          <input
            placeholder="Tìm nhanh theo IP, tên thiết bị, phòng, loại..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              width: '100%',
              maxWidth: 420,
              padding: '8px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'rgba(10, 22, 42, 0.55)',
              color: 'var(--text)',
            }}
          />
        </div>
      </div>

      {/* DEVICE TABLE */}
      <div className="panel" style={{ padding: 16 }}>
        {filtered.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Địa chỉ IP</th>
                  <th>Tên & Phòng (tùy đặt)</th>
                  <th>Hệ / Phân loại</th>
                  <th>Cổng mở</th>
                  <th>Độ tin cậy</th>
                  <th>Kết nối</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((d) => {
                  const tag = tags[d.ip];
                  const isAutoConnected =
                    (d.category === 'solar_inverter' && telemetry?.solar?.online && telemetry.solar.ip === d.ip) ||
                    (d.category === 'smart_tv' && telemetry?.tv?.online && telemetry.tv.ip === d.ip) ||
                    d.category === 'hugo_box' ||
                    (telemetry?.configured_cameras || []).some((c) => c.ip === d.ip && c.status === 'online');

                  return (
                    <tr key={`${d.ip}-${d.mac}`}>
                      <td className="mono">{d.ip}</td>
                      <td>
                        {editingIp === d.ip ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <input
                              placeholder="Tên thiết bị"
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                              style={{ width: 130, padding: '4px 8px', fontSize: 12 }}
                            />
                            <input
                              placeholder="Phòng / Khu vực"
                              value={editRoom}
                              onChange={(e) => setEditRoom(e.target.value)}
                              style={{ width: 110, padding: '4px 8px', fontSize: 12 }}
                            />
                            <button
                              type="button"
                              className="primary"
                              style={{ padding: '4px 8px', fontSize: 11.5 }}
                              onClick={() => saveTag(d.ip)}
                            >
                              Lưu
                            </button>
                            <button
                              type="button"
                              className="secondary"
                              style={{ padding: '4px 8px', fontSize: 11.5 }}
                              onClick={() => setEditingIp(null)}
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div>
                              <strong>{tag?.label || d.hint || d.category}</strong>
                              {tag?.room && (
                                <div style={{ fontSize: 11.5, color: 'var(--accent)' }}>Khu vực: {tag.room}</div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="text-btn"
                              style={{ fontSize: 11.5 }}
                              onClick={() => {
                                setEditingIp(d.ip);
                                setEditLabel(tag?.label || '');
                                setEditRoom(tag?.room || '');
                              }}
                            >
                              Đặt tên
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="pill">{d.category}</span>
                      </td>
                      <td className="mono">{d.open_ports.length ? d.open_ports.join(', ') : '—'}</td>
                      <td>{d.confidence}</td>
                      <td>
                        {isAutoConnected ? (
                          <span className="pill good">Đã kết nối</span>
                        ) : (
                          <button
                            type="button"
                            className="secondary"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={() => onConnectDevice(d)}
                          >
                            Kết nối
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
            Không có thiết bị nào khớp bộ lọc hiện tại.
          </p>
        )}
      </div>
    </div>
  );
}
