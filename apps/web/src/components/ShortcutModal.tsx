import { Share, PlusSquare, Smartphone, X } from 'lucide-react';

interface Props {
  isIos: boolean;
  iosMajorVersion: number | null;
  onClose: () => void;
}

export function ShortcutModal({ isIos, iosMajorVersion, onClose }: Props) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Hướng dẫn tạo lối tắt">
      <div className="modal-card">
        <div className="panel-header">
          <h3 className="panel-title">
            <Smartphone size={18} /> Tạo lối tắt HUGO SMART HOME AI
          </h3>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Đóng">
            <X size={16} />
          </button>
        </div>

        {isIos ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <p style={{ margin: 0 }}>
              Trên iPhone / iPad{iosMajorVersion ? ` (iOS ${iosMajorVersion})` : ''}, hệ điều hành yêu cầu thêm lối tắt thủ công qua Safari:
            </p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <li>Mở trang này bằng trình duyệt <strong>Safari</strong>.</li>
              <li>
                Chạm biểu tượng <strong>Chia sẻ</strong> <Share size={14} style={{ verticalAlign: 'middle' }} /> ở thanh công cụ phía dưới.
              </li>
              <li>
                Cuộn xuống và chọn <strong>Thêm vào MH chính</strong> <PlusSquare size={14} style={{ verticalAlign: 'middle' }} />.
              </li>
              <li>Chạm <strong>Thêm</strong> ở góc trên bên phải để hoàn tất.</li>
            </ol>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <p style={{ margin: 0 }}>
              Trình duyệt hiện tại chưa bật hộp thoại cài đặt tự động. Bạn có thể tạo lối tắt nhanh như sau:
            </p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <li>Mở menu trình duyệt (biểu tượng <strong>⋮</strong> trên Chrome / Edge).</li>
              <li>Chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.</li>
            </ol>
          </div>
        )}

        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
