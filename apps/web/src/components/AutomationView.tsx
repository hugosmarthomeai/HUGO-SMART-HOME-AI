import { useState } from 'react';
import { type AutomationRule } from '../api';
import { HugoIcon } from './HugoIcon';

interface Props {
  activeSubTab: string;
  hasBox: boolean;
  rules: AutomationRule[];
  onSaveRule: (rule: AutomationRule) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
}

function parseVietnameseRule(promptText: string): AutomationRule {
  const low = promptText.toLowerCase();
  const id = `rule-${Date.now()}`;
  if (low.includes('camera') || low.includes('người')) {
    const hourMatch = low.match(/(\d{1,2})\s*(giờ|h)/);
    const afterHour = hourMatch ? Number(hourMatch[1]) : 23;
    return {
      id,
      name: promptText.trim(),
      trigger: { type: 'camera.person_detected', after_hour: afterHour },
      action: { type: 'notify.alert', message: 'Phát hiện người trong khung giờ an ninh' },
      enabled: true,
    };
  }
  if (low.includes('pin') || low.includes('solar') || low.includes('điện')) {
    return {
      id,
      name: promptText.trim(),
      trigger: { type: 'solar.battery_soc_below', value: '25' },
      action: { type: 'notify.alert', message: 'Pin lưu trữ xuống dưới 25%, đề nghị giảm tải' },
      enabled: true,
    };
  }
  if (low.includes('mạng') || low.includes('wifi') || low.includes('router')) {
    return {
      id,
      name: promptText.trim(),
      trigger: { type: 'network.device_offline', value: 'gateway' },
      action: { type: 'diagnostics.run', target: 'network_survey' },
      enabled: true,
    };
  }
  return {
    id,
    name: promptText.trim(),
    trigger: { type: 'schedule.daily', value: '22:00' },
    action: { type: 'notify.info', message: promptText.trim() },
    enabled: true,
  };
}

export function AutomationView({ activeSubTab, hasBox, rules, onSaveRule, onDeleteRule }: Props) {
  const [promptText, setPromptText] = useState('');
  const [draft, setDraft] = useState<AutomationRule | null>(null);
  const [saving, setSaving] = useState(false);

  if (activeSubTab === 'smart_light' || activeSubTab === 'smart_garden') {
    return (
      <div className="panel" style={{ padding: 20 }}>
        <strong>
          {activeSubTab === 'smart_light'
            ? 'Chiếu sáng thông minh — Chưa gắn công tắc/đèn tương thích'
            : 'Tưới cây thông minh — Chưa gắn bộ điều khiển van tưới'}
        </strong>
        <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: 13.5 }}>
          Kiến trúc driver MQTT/HTTP cục bộ đã sẵn sàng trên Hugo Box. Khi có thiết bị thật trong mạng LAN, phân hệ này sẽ tự mở điều khiển mà không hiển thị dữ liệu giả.
        </p>
      </div>
    );
  }

  const handleConfirmSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await onSaveRule(draft);
      setDraft(null);
      setPromptText('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {/* VIETNAMESE AUTOMATION BUILDER */}
      <div className="panel" style={{ padding: 18 }}>
        <div className="section-head">
          <h2>
            <HugoIcon name="automation" /> Tạo quy tắc tự động bằng tiếng Việt (Chạy cục bộ trên Hugo Box)
          </h2>
          <span className="pill good">Offline Engine · Không cần LLM liên tục</span>
        </div>
        <p style={{ margin: '6px 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
          Mô tả quy tắc bằng tiếng Việt → hệ thống chuyển thành cấu trúc JSON có kiểm soát → bạn xem trước và bấm <strong>Xác nhận & Đồng bộ xuống Box</strong>.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            placeholder="Ví dụ: Khi camera phát hiện người sau 23 giờ thì gửi cảnh báo"
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            style={{
              flex: 1,
              minWidth: 260,
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'rgba(10, 22, 42, 0.55)',
              color: 'var(--text)',
            }}
          />
          <button
            type="button"
            className="primary"
            disabled={!promptText.trim()}
            onClick={() => setDraft(parseVietnameseRule(promptText))}
          >
            Xem trước quy tắc
          </button>
        </div>

        {draft && (
          <div className="panel" style={{ marginTop: 14, padding: 14, borderColor: 'var(--accent)' }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Bản xem trước quy tắc (yêu cầu chủ nhà xác nhận)</div>
            <pre
              className="mono"
              style={{
                margin: '0 0 12px',
                padding: 12,
                borderRadius: 8,
                background: 'rgba(6, 13, 28, 0.75)',
                fontSize: 12,
                overflowX: 'auto',
              }}
            >
              {JSON.stringify(draft, null, 2)}
            </pre>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="primary"
                disabled={!hasBox || saving}
                onClick={handleConfirmSave}
              >
                {saving ? 'Đang đồng bộ xuống Box...' : 'Xác nhận & Lưu xuống Hugo Box'}
              </button>
              <button type="button" className="secondary" onClick={() => setDraft(null)}>
                Hủy bản nháp
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SAVED RULES */}
      <div className="panel" style={{ padding: 18 }}>
        <div className="section-head">
          <h2>Quy tắc đang lưu trên Hugo Box ({rules.length})</h2>
        </div>
        {rules.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên quy tắc</th>
                  <th>Điều kiện (Trigger)</th>
                  <th>Hành động (Action)</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {r.trigger?.type}
                      {r.trigger?.after_hour !== undefined ? ` (>= ${r.trigger.after_hour}h)` : ''}
                      {r.trigger?.value ? ` (${r.trigger.value})` : ''}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {r.action?.type}
                    </td>
                    <td>
                      <span className={`pill ${r.enabled ? 'good' : ''}`}>
                        {r.enabled ? 'Đang bật' : 'Tạm tắt'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="secondary"
                          style={{ padding: '4px 9px', fontSize: 12 }}
                          onClick={() => onSaveRule({ ...r, enabled: !r.enabled })}
                        >
                          {r.enabled ? 'Tắt' : 'Bật'}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          style={{ padding: '4px 9px', fontSize: 12, color: 'var(--danger)' }}
                          onClick={() => onDeleteRule(r.id)}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Chưa có quy tắc nào được đồng bộ xuống Hugo Box. Hãy nhập một câu tiếng Việt ở khung phía trên để tạo thử.
          </p>
        )}
      </div>
    </div>
  );
}
