const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8787';

export interface AdminOverview {
  totals: { users: number; homes: number; active_support_sessions: number };
  boxes_by_status: Array<{ status: string; cnt: number }>;
}

export interface AdminBoxRow {
  id: string;
  serial: string;
  home_id: string | null;
  home_name: string | null;
  hardware_type: string;
  software_version: string;
  status: string;
  shadow_mode: number;
  last_seen_at: string | null;
}

export interface AuditRow {
  id: string;
  actor_user_id: string | null;
  home_id: string | null;
  box_id: string | null;
  action: string;
  resource: string;
  result: string;
  created_at: string;
}

async function req<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message || `Lỗi ${res.status}`);
  return data as T;
}

export const adminApi = {
  login: (phone: string, password: string) =>
    req<{ access_token: string; user: { display_name: string; platform_role: string } }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    }),
  overview: (token: string) => req<AdminOverview>('/api/v1/admin/overview', {}, token),
  listBoxes: (token: string) => req<{ boxes: AdminBoxRow[] }>('/api/v1/admin/boxes', {}, token),
  createBox: (token: string, payload: { serial: string; hardware_type: string; target_phone?: string }) =>
    req<{
      box_id: string;
      serial: string;
      one_time_box_token: string;
      one_time_activation_code: string;
      activation_expires_at: string;
    }>('/api/v1/admin/boxes', { method: 'POST', body: JSON.stringify(payload) }, token),
  auditLogs: (token: string) => req<{ audit_logs: AuditRow[] }>('/api/v1/admin/audit-logs', {}, token),
};
