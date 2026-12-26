import { useState } from 'react';
import { hugoApi } from '../api';
import { HugoIcon } from './HugoIcon';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  grounded?: boolean;
}

const QUICK_PROMPTS = [
  'Báo cáo nhanh toàn bộ tình trạng ngôi nhà hiện tại',
  'Điện mặt trời và pin lưu trữ hôm nay thế nào?',
  'Có bao nhiêu camera đang hoạt động?',
  'Thống kê thiết bị mạng LAN đang online',
  'Có dịch vụ hay thiết bị nào cần kiểm tra không?',
];

interface Props {
  token: string | null;
  homeId: string;
  homeName: string;
}

export function HugoAiView({ token, homeId, homeName }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Xin chào! Tôi là trợ lý HUGO AI của ${homeName || 'ngôi nhà bạn'}. Mọi câu trả lời đều truy vấn trực tiếp từ dữ liệu thật trên HUGO CLOUD và Hugo Box — tuyệt đối không bịa số liệu.`,
      timestamp: new Date().toLocaleTimeString('vi-VN'),
      grounded: true,
    },
  ]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean || !token || !homeId || asking) return;
    const nowStr = new Date().toLocaleTimeString('vi-VN');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean, timestamp: nowStr }]);
    setInput('');
    setAsking(true);
    try {
      const res = await hugoApi.askHugoAi(token, homeId, clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          timestamp: new Date(res.timestamp).toLocaleTimeString('vi-VN'),
          grounded: res.grounded,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? `Không thể truy vấn HUGO AI: ${err.message}` : 'Không thể truy vấn HUGO AI.',
          timestamp: new Date().toLocaleTimeString('vi-VN'),
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  if (!token || !homeId) {
    return (
      <div className="panel" style={{ padding: 20 }}>
        <strong>Đăng nhập và chọn ngôi nhà để trò chuyện với HUGO AI</strong>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="panel" style={{ padding: 16 }}>
        <div className="section-head" style={{ marginBottom: 10 }}>
          <h2>
            <HugoIcon name="ai" /> Hỏi đáp nhanh với dữ liệu thật
          </h2>
          <span className="pill good">Grounded Real Data</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              className="secondary"
              style={{ fontSize: 12.5, padding: '6px 11px' }}
              disabled={asking}
              onClick={() => ask(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '86%',
                padding: '10px 14px',
                borderRadius: 12,
                background: m.role === 'user' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 29, 56, 0.72)',
                border: '1px solid var(--border)',
                whiteSpace: 'pre-wrap',
                lineHeight: 1.5,
                fontSize: 13.5,
              }}
            >
              <div>{m.text}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                {m.role === 'user' ? 'Bạn' : 'HUGO AI'} · {m.timestamp}
                {m.grounded ? ' · Dữ liệu xác thực' : ''}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input
            placeholder="Hỏi HUGO AI về điện mặt trời, camera, mạng LAN, tình trạng Box..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'rgba(10, 22, 42, 0.55)',
              color: 'var(--text)',
            }}
          />
          <button type="submit" className="primary" disabled={asking || !input.trim()}>
            {asking ? 'Đang phân tích...' : 'Gửi câu hỏi'}
          </button>
        </form>
      </div>
    </div>
  );
}
