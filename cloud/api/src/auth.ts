import type { Context, Next } from 'hono';
import { verifyJwt, type JwtPayload } from './crypto';

export interface Env {
  APP_ENV: 'development' | 'staging' | 'production';
  OTP_PROVIDER: string;
  ALLOWED_ORIGINS?: string;
  JWT_SIGNING_SECRET?: string;
  DB: D1Database;
  BOX_GATEWAY: DurableObjectNamespace;
}

export interface AuthContextVars {
  auth: JwtPayload;
}

export function getJwtSecret(env: Env): string {
  const secret = env.JWT_SIGNING_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (env.APP_ENV === 'development') return 'hugo-dev-only-jwt-secret-do-not-use-in-prod-32b';
  throw new Error('SECURITY_VIOLATION: JWT_SIGNING_SECRET must be configured outside development');
}

export async function requireAuth(
  c: Context<{ Bindings: Env; Variables: AuthContextVars }>,
  next: Next
) {
  const header = c.req.header('Authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Thiếu token xác thực' }, 401);
  }
  const secret = getJwtSecret(c.env);
  const payload = await verifyJwt(match[1], secret);
  if (!payload) {
    return c.json({ error: 'UNAUTHORIZED', message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' }, 401);
  }

  const session = await c.env.DB.prepare(
    'SELECT id, revoked_at, expires_at FROM user_sessions WHERE id = ? AND user_id = ?'
  )
    .bind(payload.sid, payload.sub)
    .first<{ id: string; revoked_at: string | null; expires_at: string }>();

  if (!session || session.revoked_at || new Date(session.expires_at).getTime() <= Date.now()) {
    return c.json({ error: 'SESSION_REVOKED', message: 'Phiên đăng nhập đã bị thu hồi hoặc hết hạn' }, 401);
  }

  c.set('auth', payload);
  await next();
}

export function requirePlatformRole(roles: Array<'super_admin' | 'technician'>) {
  return async (c: Context<{ Bindings: Env; Variables: AuthContextVars }>, next: Next) => {
    const auth = c.get('auth');
    if (!auth || !roles.includes(auth.role as 'super_admin' | 'technician')) {
      return c.json({ error: 'FORBIDDEN', message: 'Không có quyền quản trị nền tảng' }, 403);
    }
    await next();
  };
}

export interface HomeMembership {
  home_id: string;
  user_id: string;
  role: 'home_owner' | 'member' | 'guest';
  device_permissions_json: string;
  expires_at: string | null;
}

/**
 * Mandatory backend multi-tenant check.
 * Even super_admin does NOT bypass home membership for private customer home resources.
 */
export async function checkHomeMembership(
  db: D1Database,
  homeId: string,
  userId: string,
  allowedRoles?: Array<'home_owner' | 'member' | 'guest'>
): Promise<HomeMembership | null> {
  const row = await db
    .prepare(
      `SELECT home_id, user_id, role, device_permissions_json, expires_at
       FROM home_members
       WHERE home_id = ? AND user_id = ? AND status = 'active'`
    )
    .bind(homeId, userId)
    .first<HomeMembership>();

  if (!row) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return null;
  if (allowedRoles && !allowedRoles.includes(row.role)) return null;
  return row;
}
