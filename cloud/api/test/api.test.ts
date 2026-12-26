import { describe, it, expect } from 'vitest';
import { createApp, normalizePhoneE164, assertOtpProviderSafe, type Env } from '../src/index';
import { createInMemoryD1 } from './d1-mock';

function makeEnv(db: D1Database, overrides: Partial<Env> = {}): Env {
  return {
    APP_ENV: 'development',
    OTP_PROVIDER: 'mock',
    ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
    DB: db,
    BOX_GATEWAY: {} as DurableObjectNamespace,
    ...overrides,
  };
}

async function registerUser(
  app: ReturnType<typeof createApp>,
  env: Env,
  phone: string,
  password: string,
  displayName: string
) {
  const otpRes = await app.request(
    '/api/v1/auth/otp/request',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, purpose: 'register' }),
    },
    env
  );
  expect(otpRes.status).toBe(200);
  const otpData = (await otpRes.json()) as { dev_otp: string };
  expect(otpData.dev_otp).toMatch(/^\d{6}$/);

  const regRes = await app.request(
    '/api/v1/auth/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp: otpData.dev_otp, password, display_name: displayName }),
    },
    env
  );
  expect(regRes.status).toBe(201);
  return (await regRes.json()) as {
    user: { id: string; phone_e164: string };
    access_token: string;
  };
}

describe('HUGO CLOUD API — Auth, Multi-Tenant Isolation & Box Activation', () => {
  it('normalizes Vietnamese and E.164 phone numbers accurately', () => {
    expect(normalizePhoneE164('0912345678')).toBe('+84912345678');
    expect(normalizePhoneE164('0912 345 678')).toBe('+84912345678');
    expect(normalizePhoneE164('+84912345678')).toBe('+84912345678');
    expect(normalizePhoneE164('invalid')).toBeNull();
  });

  it('strictly blocks mock OTP outside development', () => {
    expect(() => assertOtpProviderSafe('development', 'mock')).not.toThrow();
    expect(() => assertOtpProviderSafe('staging', 'mock')).toThrow(/SECURITY_VIOLATION/);
    expect(() => assertOtpProviderSafe('production', 'mock')).toThrow(/SECURITY_VIOLATION/);
  });

  it('enforces strict multi-tenant isolation between homes AND blocks super_admin from private homes', async () => {
    const { db, raw } = createInMemoryD1();
    const env = makeEnv(db);
    const app = createApp();

    const ownerA = await registerUser(app, env, '0901111111', 'StrongPassA1!', 'Chủ nhà A');
    const ownerB = await registerUser(app, env, '0902222222', 'StrongPassB2!', 'Chủ nhà B');
    const adminUser = await registerUser(app, env, '0909999999', 'AdminPass99!', 'Super Admin');

    // Promote adminUser to super_admin directly in DB and re-login to get super_admin JWT
    raw.prepare("UPDATE users SET platform_role = 'super_admin' WHERE id = ?").run(adminUser.user.id);
    const adminLoginRes = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '0909999999', password: 'AdminPass99!' }),
      },
      env
    );
    const adminAuth = (await adminLoginRes.json()) as { access_token: string };

    // Owner A creates Home A
    const homeARes = await app.request(
      '/api/v1/homes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerA.access_token}`,
        },
        body: JSON.stringify({ name: 'Nhà Gia Đình A' }),
      },
      env
    );
    expect(homeARes.status).toBe(201);
    const homeA = (await homeARes.json()) as { id: string };

    // Owner A can read Home A
    const readOwn = await app.request(
      `/api/v1/homes/${homeA.id}`,
      { headers: { Authorization: `Bearer ${ownerA.access_token}` } },
      env
    );
    expect(readOwn.status).toBe(200);

    // Owner B MUST be blocked from Home A (403)
    const crossRead = await app.request(
      `/api/v1/homes/${homeA.id}`,
      { headers: { Authorization: `Bearer ${ownerB.access_token}` } },
      env
    );
    expect(crossRead.status).toBe(403);

    // Super Admin MUST ALSO be blocked from private Home A details (privacy rule)
    const adminReadHome = await app.request(
      `/api/v1/homes/${homeA.id}`,
      { headers: { Authorization: `Bearer ${adminAuth.access_token}` } },
      env
    );
    expect(adminReadHome.status).toBe(403);

    // Super Admin CAN access platform overview
    const adminOverview = await app.request(
      '/api/v1/admin/overview',
      { headers: { Authorization: `Bearer ${adminAuth.access_token}` } },
      env
    );
    expect(adminOverview.status).toBe(200);
    const overviewData = (await adminOverview.json()) as { totals: { homes: number; users: number } };
    expect(overviewData.totals.homes).toBe(1);
    expect(overviewData.totals.users).toBe(3);

    // Regular user CANNOT access admin overview
    const userOverview = await app.request(
      '/api/v1/admin/overview',
      { headers: { Authorization: `Bearer ${ownerA.access_token}` } },
      env
    );
    expect(userOverview.status).toBe(403);
  });

  it('supports one-time factory box provisioning and activation, rejecting code reuse', async () => {
    const { db, raw } = createInMemoryD1();
    const env = makeEnv(db);
    const app = createApp();

    const owner = await registerUser(app, env, '0903333333', 'OwnerPass33!', 'Chủ nhà C');
    const admin = await registerUser(app, env, '0908888888', 'AdminPass88!', 'Admin');
    raw.prepare("UPDATE users SET platform_role = 'super_admin' WHERE id = ?").run(admin.user.id);
    const adminLogin = (await (
      await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '0908888888', password: 'AdminPass88!' }),
        },
        env
      )
    ).json()) as { access_token: string };

    // Create Home
    const home = (await (
      await app.request(
        '/api/v1/homes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
          body: JSON.stringify({ name: 'Biệt thự C' }),
        },
        env
      )
    ).json()) as { id: string };

    // Admin provisions factory Box
    const boxRes = await app.request(
      '/api/v1/admin/boxes',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminLogin.access_token}` },
        body: JSON.stringify({ serial: 'HUGO-BOX-0001', hardware_type: 'linux-arm64' }),
      },
      env
    );
    expect(boxRes.status).toBe(201);
    const boxData = (await boxRes.json()) as { one_time_activation_code: string; box_id: string };

    // Owner activates Box with one-time code
    const act1 = await app.request(
      `/api/v1/homes/${home.id}/boxes/activate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({ activation_code: boxData.one_time_activation_code }),
      },
      env
    );
    expect(act1.status).toBe(200);

    // Reusing the same one-time code MUST fail
    const act2 = await app.request(
      `/api/v1/homes/${home.id}/boxes/activate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({ activation_code: boxData.one_time_activation_code }),
      },
      env
    );
    expect(act2.status).toBe(400);
  });

  it('authenticates box telemetry, rotates box token, and enforces scoped support sessions', async () => {
    const { db, raw } = createInMemoryD1();
    const env = makeEnv(db);
    const app = createApp();

    const owner = await registerUser(app, env, '0904444444', 'OwnerPass44!', 'Chủ nhà D');
    const tech = await registerUser(app, env, '0905555555', 'TechPass55!', 'Kỹ thuật viên');
    const admin = await registerUser(app, env, '0907777777', 'AdminPass77!', 'Super Admin');
    raw.prepare("UPDATE users SET platform_role = 'technician' WHERE id = ?").run(tech.user.id);
    raw.prepare("UPDATE users SET platform_role = 'super_admin' WHERE id = ?").run(admin.user.id);

    const adminAuth = (await (
      await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: '0907777777', password: 'AdminPass77!' }),
        },
        env
      )
    ).json()) as { access_token: string };

    const home = (await (
      await app.request(
        '/api/v1/homes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
          body: JSON.stringify({ name: 'Nhà D' }),
        },
        env
      )
    ).json()) as { id: string };

    const box = (await (
      await app.request(
        '/api/v1/admin/boxes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.access_token}` },
          body: JSON.stringify({ serial: 'HUGO-BOX-0009', hardware_type: 'linux-arm64' }),
        },
        env
      )
    ).json()) as { box_id: string; one_time_box_token: string; one_time_activation_code: string };

    await app.request(
      `/api/v1/homes/${home.id}/boxes/activate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({ activation_code: box.one_time_activation_code }),
      },
      env
    );

    // 1. Box sends outbound telemetry with valid token
    const tel1 = await app.request(
      '/api/v1/box/telemetry',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Box-Serial': 'HUGO-BOX-0009',
          Authorization: `Bearer ${box.one_time_box_token}`,
        },
        body: JSON.stringify({ hardware_type: 'linux-arm64', shadow_mode: true, telemetry: { cpu: 12 } }),
      },
      env
    );
    expect(tel1.status).toBe(200);

    // 2. Admin rotates Box token -> old token immediately rejected (401)
    const rot = await app.request(
      `/api/v1/admin/boxes/${box.box_id}/rotate-token`,
      { method: 'POST', headers: { Authorization: `Bearer ${adminAuth.access_token}` } },
      env
    );
    expect(rot.status).toBe(200);
    const telOld = await app.request(
      '/api/v1/box/telemetry',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Box-Serial': 'HUGO-BOX-0009',
          Authorization: `Bearer ${box.one_time_box_token}`,
        },
        body: JSON.stringify({ telemetry: {} }),
      },
      env
    );
    expect(telOld.status).toBe(401);

    // 3. Support session rejects dangerous unrestricted shell scope
    const badScope = await app.request(
      `/api/v1/homes/${home.id}/support-sessions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({
          box_id: box.box_id,
          technician_phone: '0905555555',
          scopes: ['shell.root'],
        }),
      },
      env
    );
    expect(badScope.status).toBe(400);

    // 4. Owner grants valid scoped support session and then revokes it
    const grant = await app.request(
      `/api/v1/homes/${home.id}/support-sessions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({
          box_id: box.box_id,
          technician_phone: '0905555555',
          scopes: ['network.survey'],
          expires_hours: 4,
        }),
      },
      env
    );
    expect(grant.status).toBe(201);
    const granted = (await grant.json()) as { id: string };

    const revoke = await app.request(
      `/api/v1/homes/${home.id}/support-sessions/${granted.id}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${owner.access_token}` } },
      env
    );
    expect(revoke.status).toBe(200);
  });

  it('serves grounded HUGO AI answers, home audit logs, and blocks cross-tenant access', async () => {
    const { db } = createInMemoryD1();
    const env = makeEnv(db);
    const app = createApp();

    const owner = await registerUser(app, env, '0908888881', 'OwnerPass81!', 'Chủ nhà E');
    const outsider = await registerUser(app, env, '0908888882', 'Outsider82!', 'Người ngoài');

    const home = (await (
      await app.request(
        '/api/v1/homes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
          body: JSON.stringify({ name: 'Nhà E' }),
        },
        env
      )
    ).json()) as { id: string };

    // Owner asks HUGO AI -> grounded response
    const aiOk = await app.request(
      `/api/v1/homes/${home.id}/ai/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({ question: 'Tình trạng ngôi nhà hiện tại?' }),
      },
      env
    );
    expect(aiOk.status).toBe(200);
    const aiBody = (await aiOk.json()) as { grounded: boolean; answer: string };
    expect(aiBody.grounded).toBe(true);
    expect(aiBody.answer).toContain('Nhà E');

    // Outsider blocked from AI & Audit Logs
    const aiForbidden = await app.request(
      `/api/v1/homes/${home.id}/ai/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${outsider.access_token}` },
        body: JSON.stringify({ question: 'Xin dữ liệu nhà người khác' }),
      },
      env
    );
    expect(aiForbidden.status).toBe(403);

    const logsForbidden = await app.request(
      `/api/v1/homes/${home.id}/audit-logs`,
      { headers: { Authorization: `Bearer ${outsider.access_token}` } },
      env
    );
    expect(logsForbidden.status).toBe(403);

    // Owner reads own audit logs -> sees ai.assistant.ask entry
    const logsOk = await app.request(
      `/api/v1/homes/${home.id}/audit-logs`,
      { headers: { Authorization: `Bearer ${owner.access_token}` } },
      env
    );
    expect(logsOk.status).toBe(200);
    const logsBody = (await logsOk.json()) as { audit_logs: Array<{ action: string }> };
    expect(logsBody.audit_logs.some((l) => l.action === 'ai.assistant.ask')).toBe(true);
  });

  it('encrypts home API integrations, enforces scoped external API keys, and revokes cleanly', async () => {
    const { db } = createInMemoryD1();
    const env = makeEnv(db);
    const app = createApp();

    const owner = await registerUser(app, env, '0909999901', 'OwnerPass91!', 'Chủ nhà API');
    const outsider = await registerUser(app, env, '0909999902', 'Outsider92!', 'Người ngoài API');

    const home = (await (
      await app.request(
        '/api/v1/homes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
          body: JSON.stringify({ name: 'Nhà API Test' }),
        },
        env
      )
    ).json()) as { id: string };

    // Save LLM integration with secret -> secret must never leak back in GET
    const putRes = await app.request(
      `/api/v1/homes/${home.id}/integrations/ai_llm`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({
          provider: 'gemini',
          model_name: 'gemini-2.0-flash',
          secret: 'AIzaSySuperSecretTestKey123456789',
          enabled: true,
        }),
      },
      env
    );
    expect(putRes.status).toBe(200);

    const listRes = await app.request(
      `/api/v1/homes/${home.id}/integrations`,
      { headers: { Authorization: `Bearer ${owner.access_token}` } },
      env
    );
    expect(listRes.status).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain('AIzaSySuperSecretTestKey123456789');
    expect(listText).toContain('AIza••••6789');

    // Outsider blocked from reading integrations
    const outRes = await app.request(
      `/api/v1/homes/${home.id}/integrations`,
      { headers: { Authorization: `Bearer ${outsider.access_token}` } },
      env
    );
    expect(outRes.status).toBe(403);

    // Owner creates external API key with status.read scope
    const keyRes = await app.request(
      `/api/v1/homes/${home.id}/api-keys`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.access_token}` },
        body: JSON.stringify({ name: 'Giám sát ngoài', scopes: ['status.read'] }),
      },
      env
    );
    expect(keyRes.status).toBe(201);
    const keyData = (await keyRes.json()) as { id: string; one_time_api_key: string };
    expect(keyData.one_time_api_key.startsWith('hugo_live_')).toBe(true);

    // External status works with key, external alerts rejected (missing alerts.trigger scope)
    const extStatus = await app.request(
      '/api/v1/external/status',
      { headers: { 'X-Hugo-Api-Key': keyData.one_time_api_key } },
      env
    );
    expect(extStatus.status).toBe(200);

    const extAlertDenied = await app.request(
      '/api/v1/external/alerts',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Hugo-Api-Key': keyData.one_time_api_key },
        body: JSON.stringify({ message: 'Test' }),
      },
      env
    );
    expect(extAlertDenied.status).toBe(401);

    // Revoke key -> external status immediately 401
    const revRes = await app.request(
      `/api/v1/homes/${home.id}/api-keys/${keyData.id}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${owner.access_token}` } },
      env
    );
    expect(revRes.status).toBe(200);

    const extStatusAfter = await app.request(
      '/api/v1/external/status',
      { headers: { 'X-Hugo-Api-Key': keyData.one_time_api_key } },
      env
    );
    expect(extStatusAfter.status).toBe(401);
  });
});
