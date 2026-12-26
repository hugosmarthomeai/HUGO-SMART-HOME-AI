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

export interface ConfiguredCamera {
  id: string;
  name: string;
  ip: string;
  vendor: string;
  channel: number;
  status: string;
  error?: string;
  snapshot?: string;
}

export interface SolarSnapshot {
  online: boolean;
  ip: string;
  logger_serial: number;
  pv_power_w: number;
  pv_power_kw: number;
  battery_soc: number | null;
  battery_power_w: number;
  battery_state: string;
  load_power_w: number;
}

export interface SolarHistoryPoint {
  ts: string;
  pv_kw: number;
  soc: number | null;
  load_w: number;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: { type: string; value?: string; after_hour?: number; before_hour?: number };
  action: { type: string; target?: string; message?: string };
  enabled: boolean;
  approved_by?: string;
  created_at?: string;
}

export interface BoxTelemetry {
  cpu_percent?: number | null;
  ram_percent?: number | null;
  storage_free_gb?: number;
  storage_total_gb?: number;
  uptime_sec?: number;
  subnet_cidr?: string;
  scanned_at?: string;
  running_modules?: string[];
  go2rtc_online?: boolean;
  configured_cameras?: ConfiguredCamera[];
  discovered_devices?: DiscoveredLanDevice[];
  solar?: SolarSnapshot | null;
  solar_history?: SolarHistoryPoint[];
  automation_rules?: AutomationRule[];
  tv?: {
    online: boolean;
    ip: string;
    name: string;
    model: string;
    power_state: string;
  } | null;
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

export interface HomeMember {
  user_id: string;
  phone_e164: string;
  display_name: string;
  role: 'home_owner' | 'member' | 'guest';
  device_permissions_json?: string;
  expires_at: string | null;
  status: string;
}

export interface SupportSession {
  id: string;
  box_id: string;
  technician_user_id: string;
  technician_name: string;
  scopes_json: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_user_id: string | null;
  box_id: string | null;
  action: string;
  resource: string;
  result: string;
  meta_json?: string;
  created_at: string;
}

export interface AiAskResponse {
  answer: string;
  grounded: boolean;
  mode: string;
  timestamp: string;
}

export interface HomeIntegration {
  id: string;
  kind: 'ai_llm' | 'alert_telegram' | 'alert_webhook' | 'alert_zalo';
  provider: string;
  label: string;
  endpoint_url: string;
  model_name: string;
  has_secret: boolean;
  secret_hint: string;
  extra: Record<string, unknown>;
  enabled: boolean;
  last_tested_at: string | null;
  last_status: string;
  updated_at: string;
}

export interface HomeApiKey {
  id: string;
  name: string;
  key_prefix: string;
  scopes_json: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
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
  listMembers: (token: string, homeId: string) =>
    request<{ members: HomeMember[] }>(`/api/v1/homes/${homeId}/members`, {}, token),
  addMember: (
    token: string,
    homeId: string,
    payload: { phone: string; role: 'member' | 'guest'; device_permissions?: Record<string, unknown>; expires_at?: string | null }
  ) =>
    request<{ status: string; user_id: string; role: string }>(`/api/v1/homes/${homeId}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, token),
  removeMember: (token: string, homeId: string, memberUserId: string) =>
    request<{ status: string; user_id: string }>(`/api/v1/homes/${homeId}/members/${memberUserId}`, {
      method: 'DELETE',
    }, token),
  listSupportSessions: (token: string, homeId: string) =>
    request<{ support_sessions: SupportSession[] }>(`/api/v1/homes/${homeId}/support-sessions`, {}, token),
  grantSupportSession: (
    token: string,
    homeId: string,
    payload: { box_id: string; technician_phone: string; scopes: string[]; expires_hours: number }
  ) =>
    request<{ id: string; scopes: string[]; expires_at: string }>(`/api/v1/homes/${homeId}/support-sessions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, token),
  revokeSupportSession: (token: string, homeId: string, sessionId: string) =>
    request<{ status: string; id: string }>(`/api/v1/homes/${homeId}/support-sessions/${sessionId}`, {
      method: 'DELETE',
    }, token),
  listHomeAuditLogs: (token: string, homeId: string) =>
    request<{ audit_logs: AuditLogEntry[] }>(`/api/v1/homes/${homeId}/audit-logs`, {}, token),
  askHugoAi: (token: string, homeId: string, question: string) =>
    request<AiAskResponse>(`/api/v1/homes/${homeId}/ai/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }, token),
  listIntegrations: (token: string, homeId: string) =>
    request<{ integrations: HomeIntegration[] }>(`/api/v1/homes/${homeId}/integrations`, {}, token),
  saveIntegration: (
    token: string,
    homeId: string,
    kind: HomeIntegration['kind'],
    payload: {
      provider?: string;
      label?: string;
      endpoint_url?: string;
      model_name?: string;
      secret?: string;
      extra?: Record<string, unknown>;
      enabled?: boolean;
    }
  ) =>
    request<{ status: string; kind: string; secret_hint: string }>(
      `/api/v1/homes/${homeId}/integrations/${kind}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),
  deleteIntegration: (token: string, homeId: string, kind: HomeIntegration['kind']) =>
    request<{ status: string; kind: string }>(`/api/v1/homes/${homeId}/integrations/${kind}`, { method: 'DELETE' }, token),
  testIntegration: (token: string, homeId: string, kind: HomeIntegration['kind']) =>
    request<{ ok: boolean; status: string; detail: string }>(
      `/api/v1/homes/${homeId}/integrations/${kind}/test`,
      { method: 'POST' },
      token
    ),
  listApiKeys: (token: string, homeId: string) =>
    request<{ api_keys: HomeApiKey[] }>(`/api/v1/homes/${homeId}/api-keys`, {}, token),
  createApiKey: (token: string, homeId: string, payload: { name: string; scopes: string[] }) =>
    request<{ id: string; name: string; key_prefix: string; scopes: string[]; one_time_api_key: string }>(
      `/api/v1/homes/${homeId}/api-keys`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  revokeApiKey: (token: string, homeId: string, keyId: string) =>
    request<{ status: string; id: string }>(`/api/v1/homes/${homeId}/api-keys/${keyId}`, { method: 'DELETE' }, token),
};
