import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  maskSecret,
  verifyPassword,
  randomDigits,
  randomId,
  randomToken,
  sha256Hex,
  signJwt,
} from './crypto';
import { assertOtpProviderSafe, resolveOtpProvider, type OtpPurpose } from './otp';
import {
  checkHomeMembership,
  getJwtSecret,
  requireAuth,
  requirePlatformRole,
  type AuthContextVars,
  type Env,
} from './auth';

export { assertOtpProviderSafe } from './otp';
export type { Env } from './auth';

const VALID_OTP_PURPOSES: OtpPurpose[] = ['register', 'reset_password', 'change_phone', 'mfa'];

async function readJson<T extends Record<string, unknown>>(req: { json: <U>() => Promise<U> }): Promise<Partial<T>> {
  try {
    return (await req.json<Partial<T>>()) ?? {};
  } catch {
    return {};
  }
}

export function normalizePhoneE164(raw: string, defaultCountryCode = '+84'): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  if (cleaned.startsWith('0') && defaultCountryCode === '+84') {
    const candidate = `+84${cleaned.slice(1)}`;
    return /^\+84\d{9,10}$/.test(candidate) ? candidate : null;
  }
  return null;
}

async function writeAudit(
  db: D1Database,
  entry: {
    actorUserId?: string | null;
    homeId?: string | null;
    boxId?: string | null;
    action: string;
    resource: string;
    result: 'allow' | 'deny' | 'error';
    meta?: Record<string, unknown>;
  }
) {
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_user_id, home_id, box_id, action, resource, result, meta_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId(),
      entry.actorUserId ?? null,
      entry.homeId ?? null,
      entry.boxId ?? null,
      entry.action,
      entry.resource,
      entry.result,
      JSON.stringify(entry.meta ?? {})
    )
    .run();
}

async function verifyAndConsumeOtp(
  db: D1Database,
  phoneE164: string,
  purpose: OtpPurpose,
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const row = await db
    .prepare(
      `SELECT id, code_hash, attempts, max_attempts, expires_at, consumed_at
       FROM otp_challenges
       WHERE phone_e164 = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(phoneE164, purpose)
    .first<{
      id: string;
      code_hash: string;
      attempts: number;
      max_attempts: number;
      expires_at: string;
      consumed_at: string | null;
    }>();

  if (!row) return { ok: false, error: 'Không tìm thấy mã OTP hợp lệ' };
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: 'Mã OTP đã hết hạn' };
  }
  if (row.attempts >= row.max_attempts) {
    return { ok: false, error: 'Đã vượt quá số lần nhập sai OTP' };
  }

  const providedHash = await sha256Hex(`${row.id}:${code.trim()}`);
  if (providedHash !== row.code_hash) {
    await db
      .prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?')
      .bind(row.id)
      .run();
    return { ok: false, error: 'Mã OTP không đúng' };
  }

  await db
    .prepare("UPDATE otp_challenges SET consumed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
    .bind(row.id)
    .run();
  return { ok: true };
}

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: AuthContextVars }>();

  app.use('*', async (c, next) => {
    const origins = (c.env?.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mw = cors({
      origin: (origin) => (origins.includes(origin) ? origin : ''),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    });
    return mw(c, next);
  });

  // --- Health & Public Metadata ---
  app.get('/api/v1/health', (c) => {
    const appEnv = c.env?.APP_ENV ?? 'development';
    const otpProvider = c.env?.OTP_PROVIDER ?? 'disabled';
    assertOtpProviderSafe(appEnv, otpProvider);
    return c.json({
      service: 'hugo-smart-api',
      brand: 'HUGO SMART HOME AI',
      status: 'ok',
      env: appEnv,
      otp_provider: otpProvider,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/meta/modules', (c) => {
    return c.json({
      modules: [
        { key: 'network', name: 'Mạng gia đình', category: 'core', default_enabled: true },
        { key: 'camera_security', name: 'Camera AI & An ninh', category: 'core', default_enabled: true },
        { key: 'smart_gate', name: 'Cổng thông minh', category: 'core', default_enabled: false },
        { key: 'hugo_ai', name: 'HUGO AI CORE', category: 'core', default_enabled: true },
        { key: 'smart_ac', name: 'Điều hòa', category: 'extension', default_enabled: false },
        { key: 'tv_manager', name: 'Quản lý Tivi', category: 'extension', default_enabled: false },
        { key: 'smart_energy', name: 'Điện năng & Mặt trời', category: 'extension', default_enabled: false },
        { key: 'smart_light', name: 'Chiếu sáng', category: 'extension', default_enabled: false },
        { key: 'smart_garden', name: 'Tưới cây', category: 'extension', default_enabled: false },
      ],
    });
  });

  // --- Auth & OTP ---
  app.post('/api/v1/auth/otp/request', async (c) => {
    const body = await readJson<{ phone: string; purpose: OtpPurpose }>(c.req);
    const phoneE164 = normalizePhoneE164(body.phone ?? '');
    const purpose = body.purpose;
    if (!phoneE164) return c.json({ error: 'INVALID_PHONE', message: 'Số điện thoại không hợp lệ' }, 400);
    if (!purpose || !VALID_OTP_PURPOSES.includes(purpose)) {
      return c.json({ error: 'INVALID_PURPOSE', message: 'Mục đích OTP không hợp lệ' }, 400);
    }

    const provider = resolveOtpProvider(c.env.APP_ENV, c.env.OTP_PROVIDER);
    const id = randomId();
    const code = randomDigits(6);
    const codeHash = await sha256Hex(`${id}:${code}`);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO otp_challenges (id, phone_e164, purpose, code_hash, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(id, phoneE164, purpose, codeHash, expiresAt)
      .run();

    const delivery = await provider.send(phoneE164, code, purpose);
    return c.json({
      challenge_id: id,
      phone_e164: phoneE164,
      expires_at: expiresAt,
      provider: delivery.provider,
      ...(delivery.dev_code ? { dev_otp: delivery.dev_code } : {}),
    });
  });

  app.post('/api/v1/auth/register', async (c) => {
    const body = await readJson<{ phone: string; otp: string; password: string; display_name: string }>(c.req);
    const phoneE164 = normalizePhoneE164(body.phone ?? '');
    if (!phoneE164) return c.json({ error: 'INVALID_PHONE', message: 'Số điện thoại không hợp lệ' }, 400);
    if (!body.password || body.password.length < 8) {
      return c.json({ error: 'WEAK_PASSWORD', message: 'Mật khẩu tối thiểu 8 ký tự' }, 400);
    }
    if (!body.otp) return c.json({ error: 'MISSING_OTP', message: 'Thiếu mã xác thực OTP' }, 400);

    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .bind(phoneE164)
      .first();
    if (existing) {
      return c.json({ error: 'PHONE_EXISTS', message: 'Số điện thoại đã được đăng ký' }, 409);
    }

    const otpCheck = await verifyAndConsumeOtp(c.env.DB, phoneE164, 'register', body.otp);
    if (!otpCheck.ok) {
      return c.json({ error: 'INVALID_OTP', message: otpCheck.error }, 400);
    }

    const userId = randomId();
    const passwordHash = await hashPassword(body.password);
    const displayName = (body.display_name ?? '').trim() || 'Chủ nhà';

    await c.env.DB.prepare(
      `INSERT INTO users (id, phone_e164, password_hash, display_name, platform_role, status, phone_verified_at)
       VALUES (?, ?, ?, ?, 'user', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
    )
      .bind(userId, phoneE164, passwordHash, displayName)
      .run();

    const sessionId = randomId();
    const refreshToken = randomToken(32);
    const refreshHash = await sha256Hex(refreshToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_label, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(sessionId, userId, refreshHash, c.req.header('User-Agent')?.slice(0, 80) ?? 'web', expiresAt)
      .run();

    const accessToken = await signJwt(
      { sub: userId, sid: sessionId, role: 'user' },
      getJwtSecret(c.env),
      3600
    );

    await writeAudit(c.env.DB, {
      actorUserId: userId,
      action: 'auth.register',
      resource: `user:${userId}`,
      result: 'allow',
    });

    return c.json(
      {
        user: { id: userId, phone_e164: phoneE164, display_name: displayName, platform_role: 'user' },
        access_token: accessToken,
        refresh_token: refreshToken,
      },
      201
    );
  });

  app.post('/api/v1/auth/login', async (c) => {
    const body = await readJson<{ phone: string; password: string }>(c.req);
    const phoneE164 = normalizePhoneE164(body.phone ?? '');
    if (!phoneE164 || !body.password) {
      return c.json({ error: 'INVALID_CREDENTIALS', message: 'Sai số điện thoại hoặc mật khẩu' }, 401);
    }

    const user = await c.env.DB.prepare(
      'SELECT id, phone_e164, password_hash, display_name, platform_role, status FROM users WHERE phone_e164 = ?'
    )
      .bind(phoneE164)
      .first<{
        id: string;
        phone_e164: string;
        password_hash: string;
        display_name: string;
        platform_role: 'user' | 'technician' | 'super_admin';
        status: string;
      }>();

    if (!user || user.status !== 'active' || !(await verifyPassword(body.password, user.password_hash))) {
      return c.json({ error: 'INVALID_CREDENTIALS', message: 'Sai số điện thoại hoặc mật khẩu' }, 401);
    }

    const sessionId = randomId();
    const refreshToken = randomToken(32);
    const refreshHash = await sha256Hex(refreshToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, device_label, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(sessionId, user.id, refreshHash, c.req.header('User-Agent')?.slice(0, 80) ?? 'web', expiresAt)
      .run();

    const accessToken = await signJwt(
      { sub: user.id, sid: sessionId, role: user.platform_role },
      getJwtSecret(c.env),
      3600
    );

    return c.json({
      user: {
        id: user.id,
        phone_e164: user.phone_e164,
        display_name: user.display_name,
        platform_role: user.platform_role,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
    });
  });

  app.post('/api/v1/auth/reset-password', async (c) => {
    const body = await readJson<{ phone: string; otp: string; new_password: string }>(c.req);
    const phoneE164 = normalizePhoneE164(body.phone ?? '');
    if (!phoneE164 || !body.otp || !body.new_password || body.new_password.length < 8) {
      return c.json({ error: 'INVALID_INPUT', message: 'Thông tin đặt lại mật khẩu không hợp lệ' }, 400);
    }

    const otpCheck = await verifyAndConsumeOtp(c.env.DB, phoneE164, 'reset_password', body.otp);
    if (!otpCheck.ok) return c.json({ error: 'INVALID_OTP', message: otpCheck.error }, 400);

    const user = await c.env.DB.prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .bind(phoneE164)
      .first<{ id: string }>();
    if (!user) return c.json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài khoản' }, 404);

    const newHash = await hashPassword(body.new_password);
    await c.env.DB.prepare(
      "UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    )
      .bind(newHash, user.id)
      .run();
    await c.env.DB.prepare(
      "UPDATE user_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND revoked_at IS NULL"
    )
      .bind(user.id)
      .run();

    return c.json({ status: 'ok', message: 'Đã đặt lại mật khẩu và đăng xuất các phiên cũ' });
  });

  // --- Authenticated User & Session Routes ---
  app.get('/api/v1/auth/me', requireAuth, async (c) => {
    const auth = c.get('auth');
    const user = await c.env.DB.prepare(
      'SELECT id, phone_e164, display_name, platform_role, status, created_at FROM users WHERE id = ?'
    )
      .bind(auth.sub)
      .first();
    const sessions = await c.env.DB.prepare(
      'SELECT id, device_label, created_at, expires_at FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC'
    )
      .bind(auth.sub)
      .all();
    return c.json({ user, current_session_id: auth.sid, active_sessions: sessions.results });
  });

  app.post('/api/v1/auth/logout-others', requireAuth, async (c) => {
    const auth = c.get('auth');
    await c.env.DB.prepare(
      "UPDATE user_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND id != ? AND revoked_at IS NULL"
    )
      .bind(auth.sub, auth.sid)
      .run();
    return c.json({ status: 'ok' });
  });

  // --- Multi-tenant Homes & Members ---
  app.get('/api/v1/homes', requireAuth, async (c) => {
    const auth = c.get('auth');
    const rows = await c.env.DB.prepare(
      `SELECT h.id, h.name, h.timezone, h.address_label, h.status, hm.role, h.created_at
       FROM homes h
       INNER JOIN home_members hm ON hm.home_id = h.id
       WHERE hm.user_id = ? AND hm.status = 'active'
       ORDER BY h.created_at DESC`
    )
      .bind(auth.sub)
      .all();
    return c.json({ homes: rows.results });
  });

  app.post('/api/v1/homes', requireAuth, async (c) => {
    const auth = c.get('auth');
    const body = await readJson<{ name: string; timezone: string; address_label: string }>(c.req);
    const name = (body.name ?? '').trim();
    if (!name || name.length > 80) {
      return c.json({ error: 'INVALID_HOME_NAME', message: 'Tên ngôi nhà phải từ 1 đến 80 ký tự' }, 400);
    }

    const homeId = randomId();
    await c.env.DB.prepare(
      `INSERT INTO homes (id, name, timezone, address_label, created_by_user_id)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(homeId, name, body.timezone ?? 'Asia/Ho_Chi_Minh', (body.address_label ?? '').trim(), auth.sub)
      .run();

    await c.env.DB.prepare(
      `INSERT INTO home_members (home_id, user_id, role, device_permissions_json)
       VALUES (?, ?, 'home_owner', '{"all":true}')`
    )
      .bind(homeId, auth.sub)
      .run();

    for (const key of ['network', 'camera_security', 'hugo_ai']) {
      await c.env.DB.prepare(
        `INSERT INTO home_entitlements (id, home_id, module_key, plan_type, status)
         VALUES (?, ?, ?, 'free', 'active')`
      )
        .bind(randomId(), homeId, key)
        .run();
    }

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'home.create',
      resource: `home:${homeId}`,
      result: 'allow',
    });

    return c.json({ id: homeId, name, role: 'home_owner' }, 201);
  });

  app.get('/api/v1/homes/:homeId', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const membership = await checkHomeMembership(c.env.DB, homeId, auth.sub);
    if (!membership) {
      await writeAudit(c.env.DB, {
        actorUserId: auth.sub,
        homeId,
        action: 'home.read',
        resource: `home:${homeId}`,
        result: 'deny',
      });
      return c.json({ error: 'FORBIDDEN', message: 'Không có quyền truy cập ngôi nhà này' }, 403);
    }

    const home = await c.env.DB.prepare(
      'SELECT id, name, timezone, address_label, status, created_at FROM homes WHERE id = ?'
    )
      .bind(homeId)
      .first();
    const boxes = await c.env.DB.prepare(
      'SELECT id, serial, hardware_type, os_info, software_version, status, shadow_mode, last_seen_at, telemetry_json FROM boxes WHERE home_id = ?'
    )
      .bind(homeId)
      .all();
    const entitlements = await c.env.DB.prepare(
      'SELECT module_key, plan_type, status, valid_until FROM home_entitlements WHERE home_id = ?'
    )
      .bind(homeId)
      .all();

    return c.json({
      home,
      membership: { role: membership.role, permissions: JSON.parse(membership.device_permissions_json) },
      boxes: boxes.results,
      entitlements: entitlements.results,
    });
  });

  app.get('/api/v1/homes/:homeId/members', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const membership = await checkHomeMembership(c.env.DB, homeId, auth.sub);
    if (!membership) return c.json({ error: 'FORBIDDEN', message: 'Không có quyền truy cập' }, 403);

    const members = await c.env.DB.prepare(
      `SELECT u.id AS user_id, u.phone_e164, u.display_name, hm.role, hm.device_permissions_json, hm.expires_at, hm.status
       FROM home_members hm
       INNER JOIN users u ON u.id = hm.user_id
       WHERE hm.home_id = ? AND hm.status = 'active'`
    )
      .bind(homeId)
      .all();
    return c.json({ members: members.results });
  });

  app.post('/api/v1/homes/:homeId/members', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) {
      return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền phân quyền thành viên' }, 403);
    }

    const body = await readJson<{
      phone: string;
      role: 'member' | 'guest';
      device_permissions: Record<string, unknown>;
      expires_at: string | null;
    }>(c.req);
    const phoneE164 = normalizePhoneE164(body.phone ?? '');
    if (!phoneE164 || !body.role || !['member', 'guest'].includes(body.role)) {
      return c.json({ error: 'INVALID_INPUT', message: 'Số điện thoại hoặc vai trò không hợp lệ' }, 400);
    }

    const target = await c.env.DB.prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .bind(phoneE164)
      .first<{ id: string }>();
    if (!target) return c.json({ error: 'USER_NOT_FOUND', message: 'Người dùng chưa đăng ký tài khoản' }, 404);

    await c.env.DB.prepare(
      `INSERT INTO home_members (home_id, user_id, role, device_permissions_json, expires_at, status)
       VALUES (?, ?, ?, ?, ?, 'active')
       ON CONFLICT(home_id, user_id) DO UPDATE SET
         role = excluded.role,
         device_permissions_json = excluded.device_permissions_json,
         expires_at = excluded.expires_at,
         status = 'active'`
    )
      .bind(
        homeId,
        target.id,
        body.role,
        JSON.stringify(body.device_permissions ?? {}),
        body.expires_at ?? null
      )
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'home.member.upsert',
      resource: `user:${target.id}`,
      result: 'allow',
      meta: { role: body.role },
    });

    return c.json({ status: 'ok', user_id: target.id, role: body.role }, 201);
  });

  app.delete('/api/v1/homes/:homeId/members/:memberUserId', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const memberUserId = c.req.param('memberUserId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền xóa thành viên' }, 403);
    if (memberUserId === auth.sub) {
      return c.json({ error: 'CANNOT_REMOVE_SELF', message: 'Không thể tự xóa chủ nhà hiện tại' }, 400);
    }
    await c.env.DB.prepare("UPDATE home_members SET status = 'revoked' WHERE home_id = ? AND user_id = ?")
      .bind(homeId, memberUserId)
      .run();
    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'home.member.revoke',
      resource: `user:${memberUserId}`,
      result: 'allow',
    });
    return c.json({ status: 'revoked', user_id: memberUserId });
  });

  app.get('/api/v1/homes/:homeId/audit-logs', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const membership = await checkHomeMembership(c.env.DB, homeId, auth.sub);
    if (!membership) return c.json({ error: 'FORBIDDEN', message: 'Không có quyền xem nhật ký ngôi nhà này' }, 403);
    const logs = await c.env.DB.prepare(
      'SELECT id, actor_user_id, box_id, action, resource, result, meta_json, created_at FROM audit_logs WHERE home_id = ? ORDER BY created_at DESC LIMIT 80'
    )
      .bind(homeId)
      .all();
    return c.json({ audit_logs: logs.results });
  });

  // --- HUGO AI Assistant (Strictly Grounded in Live Real Data from D1 + Hugo Box) ---
  app.post('/api/v1/homes/:homeId/ai/ask', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const membership = await checkHomeMembership(c.env.DB, homeId, auth.sub);
    if (!membership) return c.json({ error: 'FORBIDDEN', message: 'Không có quyền truy cập trợ lý AI của ngôi nhà này' }, 403);

    const body = await readJson<{ question: string }>(c.req);
    const q = (body.question ?? '').trim();
    if (!q) return c.json({ error: 'EMPTY_QUESTION', message: 'Vui lòng nhập câu hỏi' }, 400);

    const home = await c.env.DB.prepare('SELECT name FROM homes WHERE id = ?')
      .bind(homeId)
      .first<{ name: string }>();
    const box = await c.env.DB.prepare(
      'SELECT serial, status, shadow_mode, os_info, last_seen_at, telemetry_json FROM boxes WHERE home_id = ? LIMIT 1'
    )
      .bind(homeId)
      .first<{
        serial: string;
        status: string;
        shadow_mode: number;
        os_info: string;
        last_seen_at: string | null;
        telemetry_json: string;
      }>();

    let tel: Record<string, unknown> = {};
    try {
      tel = JSON.parse(box?.telemetry_json || '{}') as Record<string, unknown>;
    } catch {
      tel = {};
    }

    const devices = Array.isArray(tel.discovered_devices) ? (tel.discovered_devices as Array<{ category?: string; ip?: string }>) : [];
    const cams = Array.isArray(tel.configured_cameras) ? (tel.configured_cameras as Array<{ name?: string; status?: string; ip?: string }>) : [];
    const solar = (tel.solar as { online?: boolean; pv_power_kw?: number; battery_soc?: number; battery_state?: string; load_power_w?: number } | null) ?? null;
    const rules = Array.isArray(tel.automation_rules) ? (tel.automation_rules as Array<{ enabled?: boolean }>) : [];
    const low = q.toLowerCase();

    const lines: string[] = [];
    if (!box) {
      lines.push(`Ngôi nhà **${home?.name || homeId}** hiện **chưa ghép Hugo Box**, nên HUGO AI chưa có dữ liệu thiết bị thật để phân tích.`);
    } else if (low.includes('điện') || low.includes('pin') || low.includes('solar') || low.includes('mặt trời')) {
      if (solar?.online) {
        lines.push(`**Dữ liệu xác thực từ biến tần Solarman V5**:`);
        lines.push(`- Công suất mặt trời (PV): **${solar.pv_power_kw ?? 0} kW**`);
        lines.push(`- Pin lưu trữ: **${solar.battery_soc ?? '—'}%** (${solar.battery_state ?? 'Không rõ'})`);
        lines.push(`- Tải tiêu thụ hiện tại: **${solar.load_power_w ?? 0} W**`);
      } else {
        lines.push('Chưa nhận được dữ liệu thật từ biến tần điện mặt trời.');
      }
    } else if (low.includes('cam') || low.includes('an ninh')) {
      const onlineCams = cams.filter((x) => x.status === 'online');
      const lanCams = devices.filter((d) => d.category === 'camera');
      lines.push(`**Hệ thống Camera (dữ liệu thật từ ${box.serial})**:`);
      lines.push(`- Dịch vụ \`go2rtc\`: **${tel.go2rtc_online ? 'Đang chạy' : 'Chưa chạy'}**`);
      lines.push(`- Camera đã kết nối xác minh: **${onlineCams.length}/${cams.length}** (${onlineCams.map((x) => x.name).join(', ') || 'chưa có'})`);
      lines.push(`- Thiết bị mở cổng RTSP 554 trên LAN (suy luận): **${lanCams.length} thiết bị**`);
    } else if (low.includes('mạng') || low.includes('thiết bị') || low.includes('wifi')) {
      const byCat: Record<string, number> = {};
      for (const d of devices) byCat[d.category || 'unknown'] = (byCat[d.category || 'unknown'] || 0) + 1;
      lines.push(`**Khảo sát mạng LAN thật (${String(tel.subnet_cidr || 'chưa rõ')})**:`);
      lines.push(`- Tổng thiết bị đang online: **${devices.length} thiết bị**`);
      lines.push(`- Phân bổ theo hệ: ${Object.entries(byCat).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'chưa có dữ liệu'}`);
    } else {
      const onlineCams = cams.filter((x) => x.status === 'online').length;
      lines.push(`**Báo cáo nhanh ngôi nhà ${home?.name || ''} (dữ liệu xác thực 100%)**:`);
      lines.push(`- Hugo Box **${box.serial}**: **${box.status === 'online' ? 'Trực tuyến' : 'Ngoại tuyến'}** (${box.os_info || 'Edge'}) · Chế độ: **${box.shadow_mode ? 'Shadow Mode' : 'Vận hành chuẩn'}**`);
      lines.push(`- Tài nguyên Box: RAM **${tel.ram_percent ?? '—'}%** · Ổ đĩa trống **${tel.storage_free_gb ?? '—'} GB**`);
      lines.push(`- Mạng LAN: **${devices.length} thiết bị** đang online · Camera trực tuyến: **${onlineCams}/${cams.length}**`);
      lines.push(
        solar?.online
          ? `- Điện mặt trời: PV **${solar.pv_power_kw ?? 0} kW** · Pin **${solar.battery_soc ?? '—'}%** (${solar.battery_state}) · Tải **${solar.load_power_w ?? 0} W**`
          : '- Điện mặt trời: chưa có dữ liệu inverter'
      );
      lines.push(`- Quy tắc tự động hóa cục bộ đang bật: **${rules.filter((r) => r.enabled).length}/${rules.length}**`);
    }

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'ai.assistant.ask',
      resource: `home:${homeId}`,
      result: 'allow',
    });

    // If the home has an enabled LLM integration, synthesize answer strictly grounded in live facts
    const llmCfg = await c.env.DB.prepare(
      "SELECT provider, endpoint_url, model_name, secret_enc FROM home_integrations WHERE home_id = ? AND kind = 'ai_llm' AND enabled = 1"
    )
      .bind(homeId)
      .first<{ provider: string; endpoint_url: string; model_name: string; secret_enc: string }>();

    if (llmCfg && llmCfg.secret_enc) {
      const apiKey = await decryptSecret(llmCfg.secret_enc, getJwtSecret(c.env));
      if (apiKey) {
        const llmAnswer = await callConfiguredLlm(llmCfg.provider, llmCfg.endpoint_url, llmCfg.model_name, apiKey, q, lines.join('\n'));
        if (llmAnswer) {
          return c.json({
            answer: llmAnswer,
            grounded: true,
            mode: `llm_${llmCfg.provider || 'custom'}`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    return c.json({
      answer: lines.join('\n'),
      grounded: true,
      mode: 'local_verified_facts',
      timestamp: new Date().toISOString(),
    });
  });

  // --- Home API Integrations (LLM, Alert Channels: Telegram / Webhook / Zalo) ---
  const VALID_INTEGRATION_KINDS = new Set(['ai_llm', 'alert_telegram', 'alert_webhook', 'alert_zalo']);

  app.get('/api/v1/homes/:homeId/integrations', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được xem cấu hình API tích hợp' }, 403);

    const rows = await c.env.DB.prepare(
      `SELECT id, kind, provider, label, endpoint_url, model_name, secret_hint, extra_json, enabled, last_tested_at, last_status, updated_at
       FROM home_integrations WHERE home_id = ? ORDER BY kind ASC`
    )
      .bind(homeId)
      .all<{
        id: string;
        kind: string;
        provider: string;
        label: string;
        endpoint_url: string;
        model_name: string;
        secret_hint: string;
        extra_json: string;
        enabled: number;
        last_tested_at: string | null;
        last_status: string;
        updated_at: string;
      }>();

    return c.json({
      integrations: rows.results.map((r) => ({
        id: r.id,
        kind: r.kind,
        provider: r.provider,
        label: r.label,
        endpoint_url: r.endpoint_url,
        model_name: r.model_name,
        has_secret: Boolean(r.secret_hint),
        secret_hint: r.secret_hint,
        extra: (() => {
          try {
            return JSON.parse(r.extra_json || '{}');
          } catch {
            return {};
          }
        })(),
        enabled: r.enabled === 1,
        last_tested_at: r.last_tested_at,
        last_status: r.last_status,
        updated_at: r.updated_at,
      })),
    });
  });

  app.put('/api/v1/homes/:homeId/integrations/:kind', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const kind = c.req.param('kind') ?? '';
    if (!VALID_INTEGRATION_KINDS.has(kind)) {
      return c.json({ error: 'INVALID_KIND', message: 'Loại tích hợp API không hợp lệ' }, 400);
    }
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền cấu hình API' }, 403);

    const body = await readJson<{
      provider: string;
      label: string;
      endpoint_url: string;
      model_name: string;
      secret: string;
      extra: Record<string, unknown>;
      enabled: boolean;
    }>(c.req);

    const existing = await c.env.DB.prepare(
      'SELECT id, secret_enc, secret_hint FROM home_integrations WHERE home_id = ? AND kind = ?'
    )
      .bind(homeId, kind)
      .first<{ id: string; secret_enc: string; secret_hint: string }>();

    const rawSecret = (body.secret ?? '').trim();
    const secretEnc = rawSecret
      ? await encryptSecret(rawSecret, getJwtSecret(c.env))
      : existing?.secret_enc ?? '';
    const secretHint = rawSecret ? maskSecret(rawSecret) : existing?.secret_hint ?? '';

    const id = existing?.id ?? randomId();
    await c.env.DB.prepare(
      `INSERT INTO home_integrations
         (id, home_id, kind, provider, label, endpoint_url, model_name, secret_enc, secret_hint, extra_json, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(home_id, kind) DO UPDATE SET
         provider = excluded.provider,
         label = excluded.label,
         endpoint_url = excluded.endpoint_url,
         model_name = excluded.model_name,
         secret_enc = excluded.secret_enc,
         secret_hint = excluded.secret_hint,
         extra_json = excluded.extra_json,
         enabled = excluded.enabled,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
    )
      .bind(
        id,
        homeId,
        kind,
        (body.provider ?? '').trim().slice(0, 64),
        (body.label ?? '').trim().slice(0, 128),
        (body.endpoint_url ?? '').trim().slice(0, 512),
        (body.model_name ?? '').trim().slice(0, 128),
        secretEnc,
        secretHint,
        JSON.stringify(body.extra ?? {}),
        body.enabled === false ? 0 : 1
      )
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'integration.upsert',
      resource: `integration:${kind}`,
      result: 'allow',
      meta: { provider: body.provider ?? '', has_secret: Boolean(secretHint) },
    });

    return c.json({ status: 'ok', kind, secret_hint: secretHint });
  });

  app.delete('/api/v1/homes/:homeId/integrations/:kind', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const kind = c.req.param('kind') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được xóa cấu hình API' }, 403);

    await c.env.DB.prepare('DELETE FROM home_integrations WHERE home_id = ? AND kind = ?').bind(homeId, kind).run();
    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'integration.delete',
      resource: `integration:${kind}`,
      result: 'allow',
    });
    return c.json({ status: 'deleted', kind });
  });

  app.post('/api/v1/homes/:homeId/integrations/:kind/test', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const kind = c.req.param('kind') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được kiểm thử tích hợp API' }, 403);

    const cfg = await c.env.DB.prepare(
      'SELECT provider, endpoint_url, model_name, secret_enc, extra_json FROM home_integrations WHERE home_id = ? AND kind = ?'
    )
      .bind(homeId, kind)
      .first<{ provider: string; endpoint_url: string; model_name: string; secret_enc: string; extra_json: string }>();
    if (!cfg) return c.json({ error: 'NOT_FOUND', message: 'Chưa cấu hình tích hợp này' }, 404);

    const secret = cfg.secret_enc ? await decryptSecret(cfg.secret_enc, getJwtSecret(c.env)) : '';
    let ok = false;
    let detail = '';

    if (kind === 'ai_llm') {
      if (!secret) {
        detail = 'Thiếu API Key LLM';
      } else {
        const reply = await callConfiguredLlm(
          cfg.provider,
          cfg.endpoint_url,
          cfg.model_name,
          secret,
          'Trả lời đúng 1 câu ngắn xác nhận kết nối HUGO SMART HOME AI thành công.',
          'Trạng thái kiểm thử kết nối API.'
        );
        ok = Boolean(reply);
        detail = reply ? `Kết nối thành công: ${reply.slice(0, 140)}` : 'Không nhận được phản hồi hợp lệ từ nhà cung cấp AI (kiểm tra Key / Model / URL).';
      }
    } else {
      const dispatched = await sendSingleAlert(kind, cfg.endpoint_url, secret || '', cfg.extra_json, {
        title: 'HUGO SMART HOME AI — Kiểm tra kênh cảnh báo',
        message: 'Đây là tin nhắn thử nghiệm từ hệ thống giám sát & cảnh báo HUGO SMART HOME AI.',
        severity: 'info',
        home_id: homeId,
      });
      ok = dispatched.ok;
      detail = dispatched.detail;
    }

    await c.env.DB.prepare(
      "UPDATE home_integrations SET last_tested_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), last_status = ? WHERE home_id = ? AND kind = ?"
    )
      .bind(ok ? 'ok' : 'error', homeId, kind)
      .run();

    return c.json({ ok, status: ok ? 'ok' : 'error', detail });
  });

  // --- Home External API Keys (For iPhone Shortcuts / OpenClaw / 3rd-party Monitoring & Alert Control) ---
  const VALID_API_KEY_SCOPES = new Set(['status.read', 'alerts.trigger', 'box.scan', 'location.report']);

  app.get('/api/v1/homes/:homeId/api-keys', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được xem danh sách API Key' }, 403);

    const rows = await c.env.DB.prepare(
      'SELECT id, name, key_prefix, scopes_json, last_used_at, revoked_at, created_at FROM home_api_keys WHERE home_id = ? ORDER BY created_at DESC LIMIT 30'
    )
      .bind(homeId)
      .all();
    return c.json({ api_keys: rows.results });
  });

  app.post('/api/v1/homes/:homeId/api-keys', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được tạo API Key' }, 403);

    const body = await readJson<{ name: string; scopes: string[] }>(c.req);
    const name = (body.name ?? '').trim();
    if (!name || name.length < 2) {
      return c.json({ error: 'INVALID_NAME', message: 'Vui lòng nhập tên gợi nhớ cho API Key' }, 400);
    }
    const scopes =
      Array.isArray(body.scopes) && body.scopes.length > 0
        ? body.scopes.filter((s) => VALID_API_KEY_SCOPES.has(s))
        : ['status.read', 'alerts.trigger'];
    if (scopes.length === 0) {
      return c.json({ error: 'INVALID_SCOPES', message: 'Phạm vi quyền API Key không hợp lệ' }, 400);
    }

    const rawKey = `hugo_live_${randomToken(24)}`;
    const prefix = rawKey.slice(0, 16);
    const keyHash = await sha256Hex(rawKey);
    const id = randomId();

    await c.env.DB.prepare(
      `INSERT INTO home_api_keys (id, home_id, name, key_prefix, key_hash, scopes_json, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, homeId, name.slice(0, 80), prefix, keyHash, JSON.stringify(scopes), auth.sub)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'home.api_key.create',
      resource: `api_key:${prefix}`,
      result: 'allow',
      meta: { scopes },
    });

    return c.json({ id, name, key_prefix: prefix, scopes, one_time_api_key: rawKey }, 201);
  });

  app.delete('/api/v1/homes/:homeId/api-keys/:keyId', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const keyId = c.req.param('keyId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được thu hồi API Key' }, 403);

    await c.env.DB.prepare(
      "UPDATE home_api_keys SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND home_id = ? AND revoked_at IS NULL"
    )
      .bind(keyId, homeId)
      .run();
    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'home.api_key.revoke',
      resource: `api_key:${keyId}`,
      result: 'allow',
    });
    return c.json({ status: 'revoked', id: keyId });
  });

  // --- Machine-to-Machine External API (Authenticated by X-Hugo-Api-Key) ---
  async function authenticateHomeApiKey(
    db: D1Database,
    rawKey: string | undefined,
    requiredScope: string
  ): Promise<{ id: string; home_id: string; scopes: string[] } | null> {
    if (!rawKey || !rawKey.startsWith('hugo_live_')) return null;
    const keyHash = await sha256Hex(rawKey.trim());
    const row = await db
      .prepare('SELECT id, home_id, scopes_json, revoked_at FROM home_api_keys WHERE key_hash = ?')
      .bind(keyHash)
      .first<{ id: string; home_id: string; scopes_json: string; revoked_at: string | null }>();
    if (!row || row.revoked_at) return null;
    let scopes: string[] = [];
    try {
      scopes = JSON.parse(row.scopes_json || '[]') as string[];
    } catch {
      scopes = [];
    }
    if (!scopes.includes(requiredScope)) return null;
    await db
      .prepare("UPDATE home_api_keys SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
      .bind(row.id)
      .run();
    return { id: row.id, home_id: row.home_id, scopes };
  }

  app.get('/api/v1/external/status', async (c) => {
    const keyInfo = await authenticateHomeApiKey(c.env.DB, c.req.header('X-Hugo-Api-Key'), 'status.read');
    if (!keyInfo) return c.json({ error: 'UNAUTHORIZED', message: 'API Key không hợp lệ hoặc thiếu quyền status.read' }, 401);

    const home = await c.env.DB.prepare('SELECT id, name, status FROM homes WHERE id = ?')
      .bind(keyInfo.home_id)
      .first<{ id: string; name: string; status: string }>();
    const boxes = await c.env.DB.prepare(
      'SELECT id, serial, status, shadow_mode, last_seen_at, telemetry_json FROM boxes WHERE home_id = ?'
    )
      .bind(keyInfo.home_id)
      .all<{ id: string; serial: string; status: string; shadow_mode: number; last_seen_at: string | null; telemetry_json: string }>();

    return c.json({
      home,
      boxes: boxes.results.map((b) => {
        let tel: Record<string, unknown> = {};
        try {
          tel = JSON.parse(b.telemetry_json || '{}') as Record<string, unknown>;
        } catch {
          tel = {};
        }
        return {
          id: b.id,
          serial: b.serial,
          status: b.status,
          shadow_mode: b.shadow_mode === 1,
          last_seen_at: b.last_seen_at,
          lan_device_count: Array.isArray(tel.discovered_devices) ? tel.discovered_devices.length : 0,
          solar: tel.solar ?? null,
          go2rtc_online: Boolean(tel.go2rtc_online),
        };
      }),
    });
  });

  app.post('/api/v1/external/alerts', async (c) => {
    const keyInfo = await authenticateHomeApiKey(c.env.DB, c.req.header('X-Hugo-Api-Key'), 'alerts.trigger');
    if (!keyInfo) return c.json({ error: 'UNAUTHORIZED', message: 'API Key không hợp lệ hoặc thiếu quyền alerts.trigger' }, 401);

    const body = await readJson<{ title: string; message: string; severity: string }>(c.req);
    const title = (body.title ?? 'Cảnh báo HUGO SMART HOME AI').trim().slice(0, 120);
    const message = (body.message ?? '').trim().slice(0, 600);
    const severity = ['info', 'warning', 'critical'].includes(body.severity ?? '') ? body.severity! : 'warning';
    if (!message) return c.json({ error: 'EMPTY_MESSAGE', message: 'Thiếu nội dung cảnh báo (message)' }, 400);

    await writeAudit(c.env.DB, {
      homeId: keyInfo.home_id,
      action: 'external.alert.trigger',
      resource: `api_key:${keyInfo.id}`,
      result: 'allow',
      meta: { title, severity },
    });

    const channels = await c.env.DB.prepare(
      "SELECT kind, endpoint_url, secret_enc, extra_json FROM home_integrations WHERE home_id = ? AND kind IN ('alert_telegram','alert_webhook','alert_zalo') AND enabled = 1"
    )
      .bind(keyInfo.home_id)
      .all<{ kind: string; endpoint_url: string; secret_enc: string; extra_json: string }>();

    const deliveries: Array<{ kind: string; ok: boolean; detail: string }> = [];
    for (const ch of channels.results) {
      const secret = ch.secret_enc ? (await decryptSecret(ch.secret_enc, getJwtSecret(c.env))) ?? '' : '';
      const r = await sendSingleAlert(ch.kind, ch.endpoint_url, secret, ch.extra_json, {
        title,
        message,
        severity,
        home_id: keyInfo.home_id,
      });
      deliveries.push({ kind: ch.kind, ...r });
    }

    return c.json({ status: 'dispatched', severity, deliveries });
  });

  app.post('/api/v1/homes/:homeId/boxes/activate', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) {
      return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền kích hoạt Hugo Box' }, 403);
    }

    const body = await readJson<{ activation_code: string }>(c.req);
    const rawCode = (body.activation_code ?? '').trim();
    if (!rawCode) return c.json({ error: 'MISSING_CODE', message: 'Thiếu mã kích hoạt' }, 400);

    const codeHash = await sha256Hex(rawCode);
    const act = await c.env.DB.prepare(
      `SELECT id, box_id, expires_at, used_at FROM box_activations WHERE activation_code_hash = ?`
    )
      .bind(codeHash)
      .first<{ id: string; box_id: string; expires_at: string; used_at: string | null }>();

    if (!act || act.used_at || new Date(act.expires_at).getTime() <= Date.now()) {
      return c.json({ error: 'INVALID_ACTIVATION_CODE', message: 'Mã kích hoạt không hợp lệ hoặc đã hết hạn' }, 400);
    }

    await c.env.DB.prepare(
      "UPDATE box_activations SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), used_by_user_id = ? WHERE id = ?"
    )
      .bind(auth.sub, act.id)
      .run();
    await c.env.DB.prepare(
      "UPDATE boxes SET home_id = ?, status = 'provisioned', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    )
      .bind(homeId, act.box_id)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      boxId: act.box_id,
      action: 'box.activate',
      resource: `box:${act.box_id}`,
      result: 'allow',
    });

    return c.json({ status: 'ok', box_id: act.box_id, home_id: homeId });
  });

  // --- HUGO ADMIN Routes (Provider Management — never bypasses customer home privacy) ---
  app.get('/api/v1/admin/overview', requireAuth, requirePlatformRole(['super_admin', 'technician']), async (c) => {
    const [users, homes, boxes, activeSupport] = await Promise.all([
      c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM users').first<{ cnt: number }>(),
      c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM homes').first<{ cnt: number }>(),
      c.env.DB.prepare('SELECT status, COUNT(*) AS cnt FROM boxes GROUP BY status').all(),
      c.env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM support_sessions WHERE revoked_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"
      ).first<{ cnt: number }>(),
    ]);

    return c.json({
      totals: {
        users: users?.cnt ?? 0,
        homes: homes?.cnt ?? 0,
        active_support_sessions: activeSupport?.cnt ?? 0,
      },
      boxes_by_status: boxes.results,
    });
  });

  app.get('/api/v1/admin/boxes', requireAuth, requirePlatformRole(['super_admin', 'technician']), async (c) => {
    const boxes = await c.env.DB.prepare(
      `SELECT b.id, b.serial, b.home_id, h.name AS home_name, b.hardware_type, b.software_version,
              b.status, b.shadow_mode, b.last_seen_at, b.telemetry_json, b.created_at
       FROM boxes b
       LEFT JOIN homes h ON h.id = b.home_id
       ORDER BY b.created_at DESC`
    ).all();
    return c.json({ boxes: boxes.results });
  });

  app.post('/api/v1/admin/boxes', requireAuth, requirePlatformRole(['super_admin']), async (c) => {
    const auth = c.get('auth');
    const body = await readJson<{ serial: string; hardware_type: string; target_phone: string; expires_hours: number }>(c.req);
    const serial = (body.serial ?? '').trim().toUpperCase();
    if (!serial || !/^[A-Z0-9\-]{6,32}$/.test(serial)) {
      return c.json({ error: 'INVALID_SERIAL', message: 'Số serial không hợp lệ (6-32 ký tự A-Z, 0-9, -)' }, 400);
    }

    const boxId = randomId();
    const boxAuthToken = randomToken(32);
    const boxAuthHash = await sha256Hex(boxAuthToken);
    const activationCode = `HUGO-${randomToken(9).toUpperCase()}`;
    const activationHash = await sha256Hex(activationCode);
    const expiresAt = new Date(Date.now() + (body.expires_hours ?? 72) * 3600 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO boxes (id, serial, auth_token_hash, hardware_type, status, shadow_mode)
       VALUES (?, ?, ?, ?, 'factory', 1)`
    )
      .bind(boxId, serial, boxAuthHash, (body.hardware_type ?? 'unknown').trim())
      .run();

    await c.env.DB.prepare(
      `INSERT INTO box_activations (id, box_id, activation_code_hash, target_phone_e164, expires_at, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        randomId(),
        boxId,
        activationHash,
        body.target_phone ? normalizePhoneE164(body.target_phone) : null,
        expiresAt,
        auth.sub
      )
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      boxId,
      action: 'admin.box.create',
      resource: `box:${serial}`,
      result: 'allow',
    });

    return c.json(
      {
        box_id: boxId,
        serial,
        one_time_box_token: boxAuthToken,
        one_time_activation_code: activationCode,
        activation_expires_at: expiresAt,
      },
      201
    );
  });

  app.get('/api/v1/admin/audit-logs', requireAuth, requirePlatformRole(['super_admin']), async (c) => {
    const logs = await c.env.DB.prepare(
      'SELECT id, actor_user_id, home_id, box_id, action, resource, result, meta_json, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 100'
    ).all();
    return c.json({ audit_logs: logs.results });
  });

  // --- Box Token Rotation (Super Admin) ---
  app.post('/api/v1/admin/boxes/:boxId/rotate-token', requireAuth, requirePlatformRole(['super_admin']), async (c) => {
    const auth = c.get('auth');
    const boxId = c.req.param('boxId') ?? '';
    const box = await c.env.DB.prepare('SELECT id, serial FROM boxes WHERE id = ?')
      .bind(boxId)
      .first<{ id: string; serial: string }>();
    if (!box) return c.json({ error: 'NOT_FOUND', message: 'Không tìm thấy Hugo Box' }, 404);

    const nextToken = randomToken(32);
    const nextHash = await sha256Hex(nextToken);
    await c.env.DB.prepare(
      "UPDATE boxes SET auth_token_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    )
      .bind(nextHash, boxId)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      boxId,
      action: 'admin.box.rotate_token',
      resource: `box:${box.serial}`,
      result: 'allow',
    });

    return c.json({ box_id: boxId, serial: box.serial, one_time_box_token: nextToken });
  });

  // --- Temporary Technician Support Sessions (Explicit Home Owner Grant & Revoke) ---
  const ALLOWED_SUPPORT_SCOPES = new Set([
    'network.survey',
    'device.configure',
    'diagnostics.read',
    'camera.configure',
  ]);

  app.get('/api/v1/homes/:homeId/support-sessions', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà được xem phiên hỗ trợ' }, 403);

    const rows = await c.env.DB.prepare(
      `SELECT s.id, s.box_id, s.technician_user_id, u.display_name AS technician_name,
              s.scopes_json, s.expires_at, s.revoked_at, s.created_at
       FROM support_sessions s
       INNER JOIN users u ON u.id = s.technician_user_id
       WHERE s.home_id = ?
       ORDER BY s.created_at DESC LIMIT 50`
    )
      .bind(homeId)
      .all();
    return c.json({ support_sessions: rows.results });
  });

  app.post('/api/v1/homes/:homeId/support-sessions', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) {
      return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền cấp phiên hỗ trợ kỹ thuật' }, 403);
    }

    const body = await readJson<{
      box_id: string;
      technician_phone: string;
      scopes: string[];
      expires_hours: number;
    }>(c.req);
    const techPhone = normalizePhoneE164(body.technician_phone ?? '');
    if (!body.box_id || !techPhone) {
      return c.json({ error: 'INVALID_INPUT', message: 'Thiếu box_id hoặc số điện thoại kỹ thuật viên' }, 400);
    }

    const box = await c.env.DB.prepare('SELECT id FROM boxes WHERE id = ? AND home_id = ?')
      .bind(body.box_id, homeId)
      .first<{ id: string }>();
    if (!box) return c.json({ error: 'BOX_NOT_FOUND', message: 'Hugo Box không thuộc ngôi nhà này' }, 404);

    const tech = await c.env.DB.prepare(
      "SELECT id FROM users WHERE phone_e164 = ? AND platform_role IN ('technician', 'super_admin') AND status = 'active'"
    )
      .bind(techPhone)
      .first<{ id: string }>();
    if (!tech) return c.json({ error: 'TECH_NOT_FOUND', message: 'Không tìm thấy tài khoản kỹ thuật viên hợp lệ' }, 404);

    const requestedScopes = Array.isArray(body.scopes) && body.scopes.length > 0
      ? body.scopes.filter((s) => ALLOWED_SUPPORT_SCOPES.has(s))
      : ['network.survey', 'device.configure'];
    if (requestedScopes.length === 0) {
      return c.json({ error: 'INVALID_SCOPES', message: 'Phạm vi quyền hỗ trợ không hợp lệ' }, 400);
    }

    const hours = Math.min(Math.max(Number(body.expires_hours ?? 4), 1), 48);
    const sessionId = randomId();
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

    await c.env.DB.prepare(
      `INSERT INTO support_sessions (id, home_id, box_id, technician_user_id, granted_by_user_id, scopes_json, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(sessionId, homeId, box.id, tech.id, auth.sub, JSON.stringify(requestedScopes), expiresAt)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      boxId: box.id,
      action: 'support.session.grant',
      resource: `support:${sessionId}`,
      result: 'allow',
      meta: { technician_user_id: tech.id, scopes: requestedScopes, expires_at: expiresAt },
    });

    return c.json({ id: sessionId, scopes: requestedScopes, expires_at: expiresAt }, 201);
  });

  app.delete('/api/v1/homes/:homeId/support-sessions/:sessionId', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const sessionId = c.req.param('sessionId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền thu hồi phiên hỗ trợ' }, 403);

    await c.env.DB.prepare(
      "UPDATE support_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND home_id = ? AND revoked_at IS NULL"
    )
      .bind(sessionId, homeId)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      action: 'support.session.revoke',
      resource: `support:${sessionId}`,
      result: 'allow',
    });

    return c.json({ status: 'revoked', id: sessionId });
  });

  // --- Remote Device Binding Command Queue (Home Owner Only; cleared immediately on Box delivery) ---
  app.post('/api/v1/homes/:homeId/boxes/:boxId/commands', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const boxId = c.req.param('boxId') ?? '';
    const owner = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner']);
    if (!owner) return c.json({ error: 'FORBIDDEN', message: 'Chỉ chủ nhà mới có quyền kết nối thiết bị' }, 403);

    const body = await readJson<{ type: string; payload: Record<string, unknown> }>(c.req);
    const allowedTypes = new Set([
      'camera.bind_rtsp',
      'camera.bind_nvr_batch',
      'camera.remove',
      'automation.upsert_rule',
      'automation.delete_rule',
    ]);
    if (!body.type || !allowedTypes.has(body.type) || !body.payload) {
      return c.json({ error: 'INVALID_COMMAND', message: 'Loại lệnh cấu hình không được hỗ trợ' }, 400);
    }

    const box = await c.env.DB.prepare('SELECT id, telemetry_json FROM boxes WHERE id = ? AND home_id = ?')
      .bind(boxId, homeId)
      .first<{ id: string; telemetry_json: string }>();
    if (!box) return c.json({ error: 'BOX_NOT_FOUND', message: 'Không tìm thấy Hugo Box' }, 404);

    let current: Record<string, unknown> = {};
    try {
      current = JSON.parse(box.telemetry_json || '{}') as Record<string, unknown>;
    } catch {
      current = {};
    }
    const queue = Array.isArray(current.pending_commands) ? [...current.pending_commands] : [];
    queue.push({ id: randomId(), type: body.type, payload: body.payload });
    current.pending_commands = queue.slice(-10);

    await c.env.DB.prepare(
      "UPDATE boxes SET telemetry_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    )
      .bind(JSON.stringify(current), box.id)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      boxId: box.id,
      action: `device.command.${body.type}`,
      resource: `box:${box.id}`,
      result: 'allow',
      meta: { ip: body.payload.ip ?? '' }, // NEVER log passwords/credentials
    });

    return c.json({ status: 'queued', message: 'Đã gửi cấu hình xuống Hugo Box (xác minh trong ~10 giây)' });
  });

  // --- Remote Read-Only LAN Scan Request (Home Owner / Member) ---
  app.post('/api/v1/homes/:homeId/boxes/:boxId/scan', requireAuth, async (c) => {
    const auth = c.get('auth');
    const homeId = c.req.param('homeId') ?? '';
    const boxId = c.req.param('boxId') ?? '';
    const membership = await checkHomeMembership(c.env.DB, homeId, auth.sub, ['home_owner', 'member']);
    if (!membership) return c.json({ error: 'FORBIDDEN', message: 'Không có quyền quét mạng ngôi nhà này' }, 403);

    const box = await c.env.DB.prepare('SELECT id, telemetry_json FROM boxes WHERE id = ? AND home_id = ?')
      .bind(boxId, homeId)
      .first<{ id: string; telemetry_json: string }>();
    if (!box) return c.json({ error: 'BOX_NOT_FOUND', message: 'Không tìm thấy Hugo Box thuộc ngôi nhà này' }, 404);

    let current: Record<string, unknown> = {};
    try {
      current = JSON.parse(box.telemetry_json || '{}') as Record<string, unknown>;
    } catch {
      current = {};
    }
    current.scan_requested = true;
    current.scan_requested_at = new Date().toISOString();

    await c.env.DB.prepare(
      "UPDATE boxes SET telemetry_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    )
      .bind(JSON.stringify(current), box.id)
      .run();

    await writeAudit(c.env.DB, {
      actorUserId: auth.sub,
      homeId,
      boxId: box.id,
      action: 'network.scan.request',
      resource: `box:${box.id}`,
      result: 'allow',
    });

    return c.json({ status: 'queued', message: 'Đã gửi lệnh quét mạng tới Hugo Box (cập nhật trong ~10–15 giây)' });
  });

  // --- Hugo Box Outbound Heartbeat Telemetry & WebSocket Gateway ---
  async function authenticateBox(db: D1Database, serialHeader: string | undefined, authHeader: string | undefined) {
    const serial = (serialHeader ?? '').trim().toUpperCase();
    const match = (authHeader ?? '').match(/^Bearer\s+(.+)$/i);
    if (!serial || !match) return null;
    const tokenHash = await sha256Hex(match[1]);
    const box = await db
      .prepare("SELECT id, serial, home_id, status FROM boxes WHERE serial = ? AND auth_token_hash = ? AND status != 'revoked'")
      .bind(serial, tokenHash)
      .first<{ id: string; serial: string; home_id: string | null; status: string }>();
    return box ?? null;
  }

  app.post('/api/v1/box/telemetry', async (c) => {
    const box = await authenticateBox(c.env.DB, c.req.header('X-Box-Serial'), c.req.header('Authorization'));
    if (!box) return c.json({ error: 'BOX_UNAUTHORIZED', message: 'Xác thực Hugo Box thất bại' }, 401);

    const prevRow = await c.env.DB.prepare('SELECT telemetry_json FROM boxes WHERE id = ?')
      .bind(box.id)
      .first<{ telemetry_json: string }>();
    let scanRequested = false;
    let pendingCommands: unknown[] = [];
    try {
      const prev = JSON.parse(prevRow?.telemetry_json || '{}') as {
        scan_requested?: boolean;
        pending_commands?: unknown[];
      };
      scanRequested = Boolean(prev.scan_requested);
      if (Array.isArray(prev.pending_commands)) pendingCommands = prev.pending_commands;
    } catch {
      scanRequested = false;
    }

    const body = await readJson<{
      hardware_type: string;
      os_info: string;
      software_version: string;
      shadow_mode: boolean;
      telemetry: Record<string, unknown>;
    }>(c.req);

    // Immediately clear delivered commands so credentials are NEVER retained on Cloud
    const nextTelemetry = { ...(body.telemetry ?? {}), scan_requested: false, pending_commands: [] };

    await c.env.DB.prepare(
      `UPDATE boxes
       SET status = 'online',
           hardware_type = COALESCE(NULLIF(?, ''), hardware_type),
           os_info = COALESCE(NULLIF(?, ''), os_info),
           software_version = COALESCE(NULLIF(?, ''), software_version),
           shadow_mode = ?,
           telemetry_json = ?,
           last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    )
      .bind(
        (body.hardware_type ?? '').slice(0, 64),
        (body.os_info ?? '').slice(0, 128),
        (body.software_version ?? '').slice(0, 32),
        body.shadow_mode === false ? 0 : 1,
        JSON.stringify(nextTelemetry),
        box.id
      )
      .run();

    return c.json({
      status: 'ok',
      box_id: box.id,
      home_id: box.home_id,
      scan_requested: scanRequested,
      pending_commands: pendingCommands,
    });
  });

  app.get('/api/v1/box/ws', async (c) => {
    const box = await authenticateBox(c.env.DB, c.req.header('X-Box-Serial'), c.req.header('Authorization'));
    if (!box) return c.json({ error: 'BOX_UNAUTHORIZED', message: 'Xác thực Hugo Box thất bại' }, 401);
    if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') {
      return c.json({ error: 'UPGRADE_REQUIRED', message: 'Yêu cầu nâng cấp WebSocket' }, 426);
    }
    const stub = c.env.BOX_GATEWAY.get(c.env.BOX_GATEWAY.idFromName(box.id));
    return stub.fetch(c.req.raw);
  });

  return app;
}

export class BoxGateway {
  private state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/status') {
      const sockets = this.state.getWebSockets();
      return Response.json({ connected_boxes: sockets.length });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('Not Found', { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message === 'string' && message === 'ping') {
      ws.send('pong');
    }
  }
}

const app = createApp();
export default app;

async function callConfiguredLlm(
  provider: string,
  endpointUrl: string,
  modelName: string,
  apiKey: string,
  question: string,
  verifiedFacts: string
): Promise<string | null> {
  const systemPrompt =
    'Bạn là trợ lý HUGO SMART HOME AI bằng tiếng Việt. Chỉ trả lời dựa trên DỮ LIỆU XÁC THỰC được cung cấp; tuyệt đối không bịa số liệu, không đoán mật khẩu và phân biệt rõ dữ liệu xác thực với suy luận.';
  const userContent = `DỮ LIỆU XÁC THỰC:\n${verifiedFacts}\n\nCÂU HỎI CỦA CHỦ NHÀ:\n${question}`;

  try {
    if (provider === 'gemini') {
      const model = (modelName || 'gemini-2.0-flash').trim();
      const base = (endpointUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    // OpenAI-compatible (OpenAI, OpenRouter, Groq, DeepSeek, FreeLLMAPI, Custom)
    const defaultBase =
      provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1'
        : provider === 'groq'
          ? 'https://api.groq.com/openai/v1'
          : 'https://api.openai.com/v1';
    const base = (endpointUrl || defaultBase).replace(/\/+$/, '');
    const model = (modelName || (provider === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini')).trim();
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        temperature: 0.2,
        max_tokens: 500,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

async function sendSingleAlert(
  kind: string,
  endpointUrl: string,
  secret: string,
  extraJson: string,
  payload: { title: string; message: string; severity: string; home_id: string }
): Promise<{ ok: boolean; detail: string }> {
  let extra: Record<string, unknown> = {};
  try {
    extra = JSON.parse(extraJson || '{}') as Record<string, unknown>;
  } catch {
    extra = {};
  }

  try {
    if (kind === 'alert_telegram') {
      const chatId = String(extra.chat_id ?? '').trim();
      if (!secret || !chatId) return { ok: false, detail: 'Thiếu Bot Token hoặc Chat ID Telegram' };
      const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(secret)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `[${payload.severity.toUpperCase()}] ${payload.title}\n${payload.message}`,
        }),
      });
      return res.ok
        ? { ok: true, detail: 'Đã gửi cảnh báo Telegram thành công' }
        : { ok: false, detail: `Telegram từ chối (HTTP ${res.status})` };
    }

    if (!endpointUrl.startsWith('https://') && !endpointUrl.startsWith('http://')) {
      return { ok: false, detail: 'Endpoint URL phải bắt đầu bằng https:// hoặc http://' };
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (secret) headers.Authorization = `Bearer ${secret}`;
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source: 'HUGO SMART HOME AI',
        ...payload,
        timestamp: new Date().toISOString(),
      }),
    });
    return res.ok
      ? { ok: true, detail: `Webhook nhận thành công (HTTP ${res.status})` }
      : { ok: false, detail: `Webhook trả lỗi HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Lỗi kết nối mạng' };
  }
}
