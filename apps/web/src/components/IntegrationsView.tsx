import { useEffect, useState } from 'react';
import { hugoApi, type HomeApiKey, type HomeIntegration } from '../api';
import { HugoIcon } from './HugoIcon';

interface Props {
  token: string | null;
  homeId: string;
  isOwner: boolean;
  onStatusMessage: (msg: string) => void;
}

const ALL_SCOPES = [
  { key: 'status.read', label: 'Đọc trạng thái nhà, Box, Solar, Camera' },
  { key: 'alerts.trigger', label: 'Kích hoạt & đẩy cảnh báo khẩn cấp' },
  { key: 'box.scan', label: 'Yêu cầu quét mạng LAN' },
  { key: 'location.report', label: 'Gửi sự kiện đến/rời nhà (iPhone Shortcuts)' },
];

export function IntegrationsView({ token, homeId, isOwner, onStatusMessage }: Props) {
  const [items, setItems] = useState<HomeIntegration[]>([]);
  const [apiKeys, setApiKeys] = useState<HomeApiKey[]>([]);
  const [busy, setBusy] = useState(false);

  // 1. AI LLM state
  const [llmProvider, setLlmProvider] = useState('gemini');
  const [llmModel, setLlmModel] = useState('gemini-2.0-flash');
  const [llmEndpoint, setLlmEndpoint] = useState('');
  const [llmSecret, setLlmSecret] = useState('');
  const [llmEnabled, setLlmEnabled] = useState(true);

  // 2. Telegram Alert state
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgEnabled, setTgEnabled] = useState(true);

  // 3. Webhook / Zalo Alert state
  const [whUrl, setWhUrl] = useState('');
  const [whSecret, setWhSecret] = useState('');
  const [whEnabled, setWhEnabled] = useState(true);

  // 4. External API Key state
  const [newKeyName, setNewKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['status.read', 'alerts.trigger']);
  const [createdOneTimeKey, setCreatedOneTimeKey] = useState('');

  const load = async () => {
    if (!token || !homeId || !isOwner) return;
    try {
      const [intRes, keyRes] = await Promise.all([
        hugoApi.listIntegrations(token, homeId),
        hugoApi.listApiKeys(token, homeId),
      ]);
      setItems(intRes.integrations);
      setApiKeys(keyRes.api_keys);

      const llm = intRes.integrations.find((x) => x.kind === 'ai_llm');
      if (llm) {
        setLlmProvider(llm.provider || 'gemini');
        setLlmModel(llm.model_name || 'gemini-2.0-flash');
        setLlmEndpoint(llm.endpoint_url || '');
        setLlmEnabled(llm.enabled);
      }
      const tg = intRes.integrations.find((x) => x.kind === 'alert_telegram');
      if (tg) {
        setTgChatId(String(tg.extra?.chat_id || ''));
        setTgEnabled(tg.enabled);
      }
      const wh = intRes.integrations.find((x) => x.kind === 'alert_webhook');
      if (wh) {
        setWhUrl(wh.endpoint_url || '');
        setWhEnabled(wh.enabled);
      }
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Không thể tải cấu hình API');
    }
  };

  useEffect(() => {
    load();
  }, [token, homeId, isOwner]);

  if (!token || !homeId) {
    return (
      <div className="panel" style={{ padding: 20 }}>
        <strong>Vui lòng đăng nhập và chọn ngôi nhà để cấu hình API.</strong>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="panel" style={{ padding: 20 }}>
        <strong>Chỉ Chủ nhà mới có quyền gắn hoặc thu hồi API Key của ngôi nhà.</strong>
      </div>
    );
  }

  const getByKind = (k: HomeIntegration['kind']) => items.find((x) => x.kind === k);

  const handleSaveLlm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await hugoApi.saveIntegration(token, homeId, 'ai_llm', {
        provider: llmProvider,
        label: `AI (${llmProvider})`,
        endpoint_url: llmEndpoint,
        model_name: llmModel,
        secret: llmSecret || undefined,
        enabled: llmEnabled,
      });
      setLlmSecret('');
      onStatusMessage('Đã mã hóa AES-256-GCM và lưu API Key AI thành công.');
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Lưu API AI thất bại');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await hugoApi.saveIntegration(token, homeId, 'alert_telegram', {
        provider: 'telegram',
        label: 'Telegram Bot Cảnh báo',
        secret: tgToken || undefined,
        extra: { chat_id: tgChatId.trim() },
        enabled: tgEnabled,
      });
      setTgToken('');
      onStatusMessage('Đã lưu kênh cảnh báo Telegram (mã hóa Bot Token).');
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Lưu Telegram thất bại');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await hugoApi.saveIntegration(token, homeId, 'alert_webhook', {
        provider: 'webhook',
        label: 'Webhook / Zalo Bridge',
        endpoint_url: whUrl.trim(),
        secret: whSecret || undefined,
        enabled: whEnabled,
      });
      setWhSecret('');
      onStatusMessage('Đã lưu kênh Webhook / Zalo cảnh báo.');
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Lưu Webhook thất bại');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (kind: HomeIntegration['kind']) => {
    setBusy(true);
    try {
      const res = await hugoApi.testIntegration(token, homeId, kind);
      onStatusMessage(res.ok ? `✅ ${res.detail}` : `⚠️ ${res.detail}`);
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Kiểm tra kết nối thất bại');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setBusy(true);
    try {
      const res = await hugoApi.createApiKey(token, homeId, {
        name: newKeyName.trim(),
        scopes: selectedScopes,
      });
      setCreatedOneTimeKey(res.one_time_api_key);
      setNewKeyName('');
      onStatusMessage(`Đã tạo API Key "${res.name}". Hãy sao chép ngay vì chỉ hiển thị 1 lần!`);
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Tạo API Key thất bại');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    setBusy(true);
    try {
      await hugoApi.revokeApiKey(token, homeId, id);
      onStatusMessage('Đã thu hồi API Key ngay lập tức.');
      await load();
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Thu hồi API Key thất bại');
    } finally {
      setBusy(false);
    }
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const llmSaved = getByKind('ai_llm');
  const tgSaved = getByKind('alert_telegram');
  const whSaved = getByKind('alert_webhook');

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* 1. AI LLM PROVIDER */}
      <div className="panel" style={{ padding: 18 }}>
        <div className="section-head">
          <h2>
            <HugoIcon name="ai" /> 1. API Trí tuệ nhân tạo (HUGO AI — Giám sát & Phân tích)
          </h2>
          <span className={`pill ${llmSaved?.last_status === 'ok' ? 'good' : llmSaved?.has_secret ? 'warn' : ''}`}>
            {llmSaved?.has_secret
              ? `Đã gắn (${llmSaved.secret_hint}) · ${llmSaved.last_status}`
              : 'Chưa gắn API Key'}
          </span>
        </div>
        <p style={{ margin: '4px 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
          Khi gắn API Key (Gemini / OpenAI / OpenRouter / Groq / FreeLLMAPI), trợ lý <strong>HUGO AI</strong> sẽ tự động kết hợp dữ liệu thật từ Hugo Box + LLM để phân tích sự cố và tư vấn an ninh. Mọi khóa được mã hóa AES-256-GCM trên Cloud.
        </p>

        <form onSubmit={handleSaveLlm} style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="llm-provider">Nhà cung cấp AI</label>
            <select id="llm-provider" value={llmProvider} onChange={(e) => setLlmProvider(e.target.value)}>
              <option value="gemini">Google Gemini API (Khuyến nghị)</option>
              <option value="openai">OpenAI</option>
              <option value="openrouter">OpenRouter</option>
              <option value="groq">Groq</option>
              <option value="custom">OpenAI-compatible tùy chỉnh</option>
            </select>
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="llm-model">Model</label>
            <input
              id="llm-model"
              className="mono"
              placeholder="gemini-2.0-flash / gpt-4o-mini"
              value={llmModel}
              onChange={(e) => setLlmModel(e.target.value)}
            />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="llm-secret">API Key {llmSaved?.has_secret ? '(để trống nếu giữ khóa cũ)' : ''}</label>
            <input
              id="llm-secret"
              type="password"
              placeholder={llmSaved?.secret_hint || 'AIza... hoặc sk-...'}
              value={llmSecret}
              onChange={(e) => setLlmSecret(e.target.value)}
            />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="llm-url">Base URL (tùy chọn)</label>
            <input
              id="llm-url"
              className="mono"
              placeholder="Mặc định theo nhà cung cấp"
              value={llmEndpoint}
              onChange={(e) => setLlmEndpoint(e.target.value)}
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={llmEnabled} onChange={(e) => setLlmEnabled(e.target.checked)} />
              Bật sử dụng LLM cho HUGO AI
            </label>
            <button type="submit" className="primary" disabled={busy}>
              Lưu API AI
            </button>
            {llmSaved?.has_secret && (
              <button type="button" className="secondary" disabled={busy} onClick={() => handleTest('ai_llm')}>
                Kiểm tra kết nối AI
              </button>
            )}
          </div>
        </form>
      </div>

      {/* 2. ALERT CHANNELS (TELEGRAM & WEBHOOK/ZALO) */}
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <div className="panel" style={{ padding: 18 }}>
          <div className="section-head">
            <h2>
              <HugoIcon name="bell" /> 2a. Kênh Cảnh báo Telegram
            </h2>
            <span className={`pill ${tgSaved?.last_status === 'ok' ? 'good' : tgSaved?.has_secret ? 'warn' : ''}`}>
              {tgSaved?.has_secret ? `${tgSaved.secret_hint} · ${tgSaved.last_status}` : 'Chưa gắn'}
            </span>
          </div>
          <form onSubmit={handleSaveTelegram}>
            <div className="field">
              <label htmlFor="tg-token">Telegram Bot Token</label>
              <input
                id="tg-token"
                type="password"
                placeholder={tgSaved?.secret_hint || '123456:ABC-DEF...'}
                value={tgToken}
                onChange={(e) => setTgToken(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="tg-chat">Chat ID / Group ID nhận cảnh báo</label>
              <input
                id="tg-chat"
                className="mono"
                placeholder="Ví dụ: -1001234567890"
                value={tgChatId}
                onChange={(e) => setTgChatId(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={tgEnabled} onChange={(e) => setTgEnabled(e.target.checked)} />
                Bật kênh
              </label>
              <button type="submit" className="primary" disabled={busy}>
                Lưu Telegram
              </button>
              {tgSaved?.has_secret && (
                <button type="button" className="secondary" disabled={busy} onClick={() => handleTest('alert_telegram')}>
                  Gửi cảnh báo thử
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="panel" style={{ padding: 18 }}>
          <div className="section-head">
            <h2>
              <HugoIcon name="shield" /> 2b. Webhook / Zalo Bridge Cảnh báo
            </h2>
            <span className={`pill ${whSaved?.last_status === 'ok' ? 'good' : whSaved?.endpoint_url ? 'warn' : ''}`}>
              {whSaved?.endpoint_url ? whSaved.last_status : 'Chưa gắn'}
            </span>
          </div>
          <form onSubmit={handleSaveWebhook}>
            <div className="field">
              <label htmlFor="wh-url">Webhook Endpoint URL (Zalo Bridge / n8n / Custom)</label>
              <input
                id="wh-url"
                className="mono"
                placeholder="https://..."
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="wh-secret">Bearer Token (tùy chọn)</label>
              <input
                id="wh-secret"
                type="password"
                placeholder={whSaved?.secret_hint || 'Để trống nếu không yêu cầu'}
                value={whSecret}
                onChange={(e) => setWhSecret(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={whEnabled} onChange={(e) => setWhEnabled(e.target.checked)} />
                Bật kênh
              </label>
              <button type="submit" className="primary" disabled={busy}>
                Lưu Webhook
              </button>
              {whSaved?.endpoint_url && (
                <button type="button" className="secondary" disabled={busy} onClick={() => handleTest('alert_webhook')}>
                  Gửi cảnh báo thử
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* 3. EXTERNAL MONITORING & CONTROL API KEYS */}
      <div className="panel" style={{ padding: 18 }}>
        <div className="section-head">
          <h2>
            <HugoIcon name="lock" /> 3. API Key Điều khiển & Giám sát ngoài (iPhone Shortcuts / OpenClaw / Bên thứ 3)
          </h2>
        </div>
        <p style={{ margin: '4px 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
          Tạo khóa <span className="mono">hugo_live_...</span> có phân quyền rõ ràng để hệ thống bên ngoài đọc trạng thái giám sát (<span className="mono">GET /api/v1/external/status</span>) hoặc kích hoạt cảnh báo (<span className="mono">POST /api/v1/external/alerts</span>) bằng header <span className="mono">X-Hugo-Api-Key</span>.
        </p>

        <form onSubmit={handleCreateApiKey} style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ margin: 0, flex: '1 1 240px' }}>
              <label htmlFor="key-name">Tên gợi nhớ API Key</label>
              <input
                id="key-name"
                placeholder="Ví dụ: iPhone Shortcuts Chủ nhà / Hệ thống Giám sát"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="primary" disabled={busy || selectedScopes.length === 0}>
              + Tạo API Key mới
            </button>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5 }}>
            {ALL_SCOPES.map((s) => (
              <label key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={selectedScopes.includes(s.key)}
                  onChange={() => toggleScope(s.key)}
                />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </form>

        {createdOneTimeKey && (
          <div className="panel" style={{ marginTop: 14, padding: 14, borderColor: 'var(--accent)' }}>
            <strong style={{ color: 'var(--accent)' }}>API Key mới tạo (chỉ hiển thị 1 lần duy nhất):</strong>
            <div className="mono" style={{ marginTop: 6, wordBreak: 'break-all', fontSize: 13 }}>
              {createdOneTimeKey}
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="primary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => {
                  navigator.clipboard?.writeText(createdOneTimeKey);
                  onStatusMessage('Đã sao chép API Key vào clipboard.');
                }}
              >
                Sao chép Key
              </button>
              <button
                type="button"
                className="secondary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setCreatedOneTimeKey('')}
              >
                Ẩn khóa
              </button>
            </div>
          </div>
        )}

        {apiKeys.length > 0 && (
          <div style={{ overflowX: 'auto', marginTop: 14 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Tiền tố khóa</th>
                  <th>Phạm vi quyền</th>
                  <th>Dùng gần nhất</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {apiKeys.map((k) => (
                  <tr key={k.id}>
                    <td>
                      <strong>{k.name}</strong>
                    </td>
                    <td className="mono">{k.key_prefix}•••</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      {k.scopes_json}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {k.last_used_at ? new Date(k.last_used_at).toLocaleString('vi-VN') : 'Chưa dùng'}
                    </td>
                    <td>
                      <span className={`pill ${k.revoked_at ? '' : 'good'}`}>
                        {k.revoked_at ? 'Đã thu hồi' : 'Đang hoạt động'}
                      </span>
                    </td>
                    <td>
                      {!k.revoked_at ? (
                        <button
                          type="button"
                          className="secondary"
                          style={{ padding: '4px 10px', fontSize: 12, color: 'var(--danger)' }}
                          onClick={() => handleRevokeKey(k.id)}
                        >
                          Thu hồi
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
