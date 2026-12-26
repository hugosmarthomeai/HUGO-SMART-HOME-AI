const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8787';

export interface UserProfile {
  id: string;
  phone_e164: string;
  display_name: string;
  platform_role: 'user' | 'technician' | 'super_admin';
}

export interface HomeSummary {
  id: string;
  name: string;
  timezone: string;
  address_label: string;
  status: string;
  role: 'home_owner' | 'member' | 'guest';
}

export interface DiscoveredLanDevice {
  ip: string;
  mac: string;
  state: string;
  interface: string;
  category: string;
  confidence: string;
  open_ports: number[];
  discovery_method?: string;
  suggested_driver?: string;
  hint?: string;
}

export interface HomeDetail {
  home: { id: string; name: string; timezone: string; address_label: string; status: string };
  membership: { role: string; permissions: Record<string, unknown> };
  boxes: Array<{
    id: string;
    serial: string;
    hardware_type: string;
    os_info?: string;
    software_version: string;
    status: string;
    shadow_mode: number;
    last_seen_at: string | null;
    telemetry_json?: string;
  }>;
  entitlements: Array<{
    module_key: string;
    plan_type: string;
    status: string;
    valid_until: string | null;
  }>;
}

async function request<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string; error?: string }).message || `Lỗi máy chủ (${res.status})`);
  }
  return data as T;
}

export const hugoApi = {
  baseUrl: API_BASE,
  health: () => request<{ status: string; env: string; otp_provider: string }>('/api/v1/health'),
  requestOtp: (phone: string, purpose: 'register' | 'reset_password') =>
    request<{ challenge_id: string; dev_otp?: string; provider: string }>('/api/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone, purpose }),
    }),
  register: (payload: { phone: string; otp: string; password: string; display_name: string }) =>
    request<{ user: UserProfile; access_token: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (phone: string, password: string) =>
    request<{ user: UserProfile; access_token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    }),
  me: (token: string) =>
    request<{ user: UserProfile; active_sessions: Array<{ id: string; device_label: string; created_at: string }> }>(
      '/api/v1/auth/me',
      {},
      token
    ),
  listHomes: (token: string) => request<{ homes: HomeSummary[] }>('/api/v1/homes', {}, token),
  createHome: (token: string, name: string, address_label = '') =>
    request<{ id: string; name: string }>('/api/v1/homes', {
      method: 'POST',
      body: JSON.stringify({ name, address_label }),
    }, token),
  getHomeDetail: (token: string, homeId: string) =>
    request<HomeDetail>(`/api/v1/homes/${homeId}`, {}, token),
  activateBox: (token: string, homeId: string, activation_code: string) =>
    request<{ status: string; box_id: string }>(`/api/v1/homes/${homeId}/boxes/activate`, {
      method: 'POST',
      body: JSON.stringify({ activation_code }),
    }, token),
  triggerBoxScan: (token: string, homeId: string, boxId: string) =>
    request<{ status: string; message: string }>(`/api/v1/homes/${homeId}/boxes/${boxId}/scan`, {
      method: 'POST',
    }, token),
  sendBoxCommand: (token: string, homeId: string, boxId: string, type: string, payload: Record<string, unknown>) =>
    request<{ status: string; message: string }>(`/api/v1/homes/${homeId}/boxes/${boxId}/commands`, {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    }, token),
};
