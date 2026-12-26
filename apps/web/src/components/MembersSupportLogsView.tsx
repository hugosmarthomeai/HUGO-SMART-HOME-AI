import { useEffect, useState } from 'react';
import {
  hugoApi,
  type AuditLogEntry,
  type HomeDetail,
  type HomeMember,
  type SupportSession,
} from '../api';
import { HugoIcon } from './HugoIcon';

interface Props {
  mode: 'members' | 'services' | 'logs';
  activeSubTab: string;
  token: string | null;
  homeId: string;
  boxId: string | null;
  isOwner: boolean;
  entitlements: HomeDetail['entitlements'];
  onStatusMessage: (msg: string) => void;
}

export function MembersSupportLogsView({
  mode,
  activeSubTab,
  token,
  homeId,
  boxId,
  isOwner,
  entitlements,
  onStatusMessage,
}: Props) {
  const [members, setMembers] = useState<HomeMember[]>([]);
  const [sessions, setSessions] = useState<SupportSession[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Add Member form
  const [memberPhone, setMemberPhone] = useState('');
  const [memberRole, setMemberRole] = useState<'member' | 'guest'>('member');

  // Grant Support form
  const [techPhone, setTechPhone] = useState('');
  const [hours, setHours] = useState(4);

  const load = async () => {
    if (!token || !homeId) return;
    setLoading(true);
    try {
      if (mode === 'members') {
        const res = await hugoApi.listMembers(token, homeId);
        setMembers(res.members);
      } else if (mode === 'services' && activeSubTab === 'support' && isOwner) {
        const res = await hugoApi.listSupportSessions(token, homeId);
        setSessions(res.support_sessions);
      } else if (mode === 'logs') {
        const res = await hugoApi.listHomeAuditLogs(token, homeId);
        setLogs(res.audit_logs);
      }
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Không thể tải dữ liệu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [mode, activeSubTab, token, homeId]);

  if (!token || !homeId) {
    return (
      <div className="panel" style={{ padding: 20 }}>
        <strong>Vui lòng đăng nhập và chọn ngôi nhà để xem mục này.</strong>
      </div>
    );
  }

  if (mode === 'members') {
    const handleAddMember = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        await hugoApi.addMember(token, homeId, { phone: memberPhone.trim(), role: memberRole });
        setMemberPhone('');
        onStatusMessage('Đã thêm thành viên vào ngôi nhà.');
        load();
      } catch (err) {
        onStatusMessage(err instanceof Error ? err.message : 'Không thể thêm thành viên');
      }
    };

    const handleRemove = async (uid: string) => {
      try {
        await hugoApi.removeMember(token, homeId, uid);
        onStatusMessage('Đã thu hồi quyền truy cập thành viên.');
        load();
      } catch (err) {
        onStatusMessage(err instanceof Error ? err.message : 'Không thể xóa thành viên');
      }
    };

    return (
      <div style={{ display: 'grid', gap: 14 }}>
        <div className="panel" style={{ padding: 18 }}>
          <div className="section-head">
            <h2>
              <HugoIcon name="users" /> Danh sách thành viên ngôi nhà ({members.length})
            </h2>
            <button type="button" className="secondary" onClick={load} disabled={loading}>
              Làm mới
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên hiển thị</th>
                  <th>Số điện thoại</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.user_id}>
                    <td>
                      <strong>{m.display_name}</strong>
                    </td>
                    <td className="mono">{m.phone_e164}</td>
                    <td>
                      <span className={`pill ${m.role === 'home_owner' ? 'good' : ''}`}>
                        {m.role === 'home_owner' ? 'Chủ nhà' : m.role === 'member' ? 'Thành viên' : 'Khách'}
                      </span>
                    </td>
                    <td>{m.status}</td>
                    <td>
                      {isOwner && m.role !== 'home_owner' ? (
                        <button
                          type="button"
                          className="secondary"
                          style={{ padding: '4px 10px', fontSize: 12, color: 'var(--danger)' }}
                          onClick={() => handleRemove(m.user_id)}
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
        </div>

        {isOwner && (
          <div className="panel" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0 }}>Thêm thành viên / Khách bằng số điện thoại</h3>
            <form onSubmit={handleAddMember} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div className="field" style={{ margin: 0, flex: '1 1 200px' }}>
                <label htmlFor="m-phone">Số điện thoại đã đăng ký HUGO</label>
                <input
                  id="m-phone"
                  placeholder="09xxxxxxxx"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  required
                />
              </div>
              <div className="field" style={{ margin: 0, width: 160 }}>
                <label htmlFor="m-role">Vai trò</label>
                <select id="m-role" value={memberRole} onChange={(e) => setMemberRole(e.target.value as 'member' | 'guest')}>
                  <option value="member">Thành viên</option>
                  <option value="guest">Khách (giới hạn)</option>
                </select>
              </div>
              <button type="submit" className="primary">
                Thêm thành viên
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'services') {
    if (activeSubTab === 'support') {
      const handleGrant = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!boxId) return;
        try {
          await hugoApi.grantSupportSession(token, homeId, {
            box_id: boxId,
            technician_phone: techPhone.trim(),
            scopes: ['network.survey', 'device.configure', 'diagnostics.read', 'camera.configure'],
            expires_hours: hours,
          });
          setTechPhone('');
          onStatusMessage('Đã cấp phiên hỗ trợ kỹ thuật tạm thời.');
          load();
        } catch (err) {
          onStatusMessage(err instanceof Error ? err.message : 'Không thể cấp phiên hỗ trợ');
        }
      };

      const handleRevoke = async (sid: string) => {
        try {
          await hugoApi.revokeSupportSession(token, homeId, sid);
          onStatusMessage('Đã thu hồi quyền hỗ trợ kỹ thuật ngay lập tức.');
          load();
        } catch (err) {
          onStatusMessage(err instanceof Error ? err.message : 'Không thể thu hồi phiên hỗ trợ');
        }
      };

      return (
        <div style={{ display: 'grid', gap: 14 }}>
          {isOwner && boxId && (
            <div className="panel" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0 }}>Cấp quyền hỗ trợ từ xa tạm thời cho Kỹ thuật viên</h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                Super Admin không mặc nhiên có quyền xem nhà bạn. Chỉ khi bạn cấp phiên này, kỹ thuật viên mới được khảo sát mạng và cấu hình trong thời hạn cho phép.
              </p>
              <form onSubmit={handleGrant} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="field" style={{ margin: 0, flex: '1 1 220px' }}>
                  <label htmlFor="tech-phone">Số điện thoại kỹ thuật viên HUGO CYBERX</label>
                  <input
                    id="tech-phone"
                    placeholder="09xxxxxxxx"
                    value={techPhone}
                    onChange={(e) => setTechPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="field" style={{ margin: 0, width: 150 }}>
                  <label htmlFor="tech-hours">Thời hạn (giờ)</label>
                  <input
                    id="tech-hours"
                    type="number"
                    min={1}
                    max={48}
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value) || 4)}
                  />
                </div>
                <button type="submit" className="primary">
                  Cấp quyền tạm thời
                </button>
              </form>
            </div>
          )}

          <div className="panel" style={{ padding: 18 }}>
            <div className="section-head">
              <h2>Lịch sử phiên hỗ trợ kỹ thuật ({sessions.length})</h2>
              <button type="button" className="secondary" onClick={load} disabled={loading}>
                Làm mới
              </button>
            </div>
            {sessions.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Kỹ thuật viên</th>
                      <th>Phạm vi quyền</th>
                      <th>Hết hạn</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => {
                      const active = !s.revoked_at && new Date(s.expires_at).getTime() > Date.now();
                      return (
                        <tr key={s.id}>
                          <td>{s.technician_name}</td>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {s.scopes_json}
                          </td>
                          <td>{new Date(s.expires_at).toLocaleString('vi-VN')}</td>
                          <td>
                            <span className={`pill ${active ? 'good' : ''}`}>
                              {s.revoked_at ? 'Đã thu hồi' : active ? 'Đang hiệu lực' : 'Hết hạn'}
                            </span>
                          </td>
                          <td>
                            {active && isOwner ? (
                              <button
                                type="button"
                                className="secondary"
                                style={{ padding: '4px 10px', fontSize: 12, color: 'var(--danger)' }}
                                onClick={() => handleRevoke(s.id)}
                              >
                                Thu hồi ngay
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Chưa có phiên hỗ trợ kỹ thuật nào được cấp cho ngôi nhà này.
              </p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="panel" style={{ padding: 18 }}>
        <div className="section-head">
          <h2>
            <HugoIcon name="license" /> Module & Bản quyền đã kích hoạt ({entitlements.length})
          </h2>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã Module</th>
                <th>Gói dịch vụ</th>
                <th>Trạng thái</th>
                <th>Hiệu lực đến</th>
              </tr>
            </thead>
            <tbody>
              {entitlements.map((e) => (
                <tr key={e.module_key}>
                  <td className="mono">{e.module_key}</td>
                  <td>{e.plan_type}</td>
                  <td>
                    <span className={`pill ${e.status === 'active' ? 'good' : ''}`}>{e.status}</span>
                  </td>
                  <td>{e.valid_until ? new Date(e.valid_until).toLocaleDateString('vi-VN') : 'Không giới hạn'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // mode === 'logs'
  return (
    <div className="panel" style={{ padding: 18 }}>
      <div className="section-head">
        <h2>
          <HugoIcon name="clipboard" /> Nhật ký hoạt động & Kiểm toán thực tế ({logs.length})
        </h2>
        <button type="button" className="secondary" onClick={load} disabled={loading}>
          Làm mới
        </button>
      </div>
      {logs.length > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Hành động</th>
                <th>Tài nguyên</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {new Date(l.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td className="mono">{l.action}</td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {l.resource}
                  </td>
                  <td>
                    <span className={`pill ${l.result === 'allow' ? 'good' : 'warn'}`}>{l.result}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
          Chưa có bản ghi nhật ký nào cho ngôi nhà này.
        </p>
      )}
    </div>
  );
}
