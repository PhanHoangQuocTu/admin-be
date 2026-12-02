// API smoke test for a running instance (local/disposable database only: it writes data).
//   node scripts/smoke.mjs [baseUrl] [apiPrefix]
// Environment:
//   SMOKE_EMAIL     SUPER_ADMIN/ADMIN email           (default tuphan694@gmail.com)
//   SMOKE_PASSWORD  current password                  (default admin123@, the dev bootstrap one)
//   SMOKE_NEW_PASSWORD  strong password used when a change is forced
//                       (default Smoke-Test-Strong-Password-2026)
// Re-running after the forced change: SMOKE_PASSWORD=<the new password>.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const prefix = process.argv[3] ?? 'api/v1';
const email = process.env.SMOKE_EMAIL ?? 'tuphan694@gmail.com';
let password = process.env.SMOKE_PASSWORD ?? 'admin123@';
const newPassword =
  process.env.SMOKE_NEW_PASSWORD ?? 'Smoke-Test-Strong-Password-2026';
const tag = randomUUID().slice(0, 6);
let step = 0;
const results = [];
let token = '';
let cookie = '';

async function call(
  method,
  path,
  { body, status = 200, auth = true, headers = {} } = {},
) {
  const response = await fetch(
    `${base}/${path === 'health' ? '' : `${prefix}/`}${path}`,
    {
      method,
      signal: AbortSignal.timeout(20000),
      headers: {
        'content-type': 'application/json',
        ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  assert.equal(
    response.status,
    status,
    `${method} ${path} → HTTP ${response.status} (expected ${status})`,
  );
  const setCookie = response.headers.get('set-cookie');
  if (setCookie?.startsWith('refresh_token=')) cookie = setCookie.split(';')[0];
  const json = await response.json();
  assert.equal(json.success, status < 400, `${path}: envelope.success`);
  assert.equal(json.statusCode, status);
  assert.ok(json.requestId && json.timestamp, `${path}: requestId/timestamp`);
  assert.doesNotMatch(
    JSON.stringify(json),
    /passwordHash|password_hash|tokenHash|token_hash|"refreshToken"/,
  );
  return json;
}
async function run(name, fn) {
  step += 1;
  try {
    await fn();
    results.push([step, name, 'PASS']);
    process.stdout.write(`PASS ${String(step).padStart(2)} ${name}\n`);
  } catch (error) {
    results.push([step, name, 'FAIL']);
    process.stdout.write(
      `FAIL ${String(step).padStart(2)} ${name}: ${error.message}\n`,
    );
    throw error;
  }
}

try {
  await run(
    'health: /health and readiness (database only, no Redis)',
    async () => {
      const health = await call('GET', 'health', { auth: false });
      assert.deepEqual(health.data, {
        status: 'ok',
        checks: { database: 'up' },
      });
      await call('GET', 'health/ready', { auth: false });
    },
  );
  await run('protected endpoints reject unauthenticated access', async () => {
    for (const path of [
      'admin/users',
      'admin/dashboard/overview',
      'admin/roles',
    ])
      assert.equal(
        (await call('GET', path, { status: 401, auth: false })).code,
        'AUTH_UNAUTHORIZED',
      );
  });
  let forced = false;
  await run('login with the bootstrap/admin account', async () => {
    const login = await call('POST', 'admin/auth/login', {
      auth: false,
      body: { email, password },
    });
    token = login.data.accessToken;
    forced = login.data.requiresPasswordChange;
    assert.equal(login.data.tokenType, 'Bearer');
    assert.ok(cookie.startsWith('refresh_token='), 'refresh cookie set');
    assert.ok(!('refreshToken' in login.data), 'refresh token not in JSON');
    assert.ok(login.data.permissions.includes('dashboard:read'));
  });
  if (forced) {
    await run(
      'first login: password change is enforced on admin APIs',
      async () => {
        const blocked = await call('GET', 'admin/users', { status: 403 });
        assert.equal(blocked.code, 'PASSWORD_CHANGE_REQUIRED');
        assert.equal(
          (await call('GET', 'admin/auth/me')).data.mustChangePassword,
          true,
        );
      },
    );
    await run(
      'change password to a strong credential (all sessions revoked)',
      async () => {
        await call('POST', 'admin/auth/change-password', {
          body: {
            fullName: 'Smoke Administrator',
            currentPassword: password,
            newPassword,
            confirmPassword: newPassword,
          },
        });
        await call('GET', 'admin/auth/me', { status: 401 });
        password = newPassword;
      },
    );
    await run('login again with the new password', async () => {
      const login = await call('POST', 'admin/auth/login', {
        auth: false,
        body: { email, password },
      });
      assert.equal(login.data.requiresPasswordChange, false);
      token = login.data.accessToken;
    });
  }
  await run('fetch the current admin', async () => {
    const me = await call('GET', 'admin/auth/me');
    assert.equal(me.data.email, email);
    assert.equal(me.data.mustChangePassword, false);
  });
  await run('dashboard overview', async () => {
    const overview = await call('GET', 'admin/dashboard/overview');
    assert.equal(typeof overview.data.totalUsers, 'number');
  });

  let userId = '';
  await run('create, update, deactivate and reactivate a user', async () => {
    const created = await call('POST', 'admin/users', {
      status: 201,
      body: { fullName: 'Smoke User', email: `smoke-${tag}@example.test` },
    });
    userId = created.data.id;
    assert.equal(created.data.role, 'LEARNER');
    assert.equal(
      (
        await call('PATCH', `admin/users/${userId}`, {
          body: { fullName: 'Smoke User Updated' },
        })
      ).data.fullName,
      'Smoke User Updated',
    );
    assert.equal(
      (
        await call('PATCH', `admin/users/${userId}/status`, {
          body: { status: 'INACTIVE', reason: 'smoke' },
        })
      ).data.status,
      'INACTIVE',
    );
    assert.equal(
      (
        await call('PATCH', `admin/users/${userId}/status`, {
          body: { status: 'ACTIVE' },
        })
      ).data.status,
      'ACTIVE',
    );
    const list = await call('GET', `admin/users?search=smoke-${tag}`);
    assert.equal(list.data.length, 1);
    assert.equal(list.meta.pagination.totalItems, 1);
  });

  await run('review roles and recent sign-ins', async () => {
    const roles = await call('GET', 'admin/roles');
    assert.ok(
      roles.data.some(
        (item) =>
          item.role === 'SUPER_ADMIN' &&
          item.permissions.includes('admins:read'),
      ),
    );
    const tracking = await call(
      'GET',
      'admin/dashboard/user-tracking?windowMinutes=60',
    );
    assert.equal(tracking.data.windowMinutes, 60);
  });

  await run('refresh rotation, then logout revokes the session', async () => {
    const refreshed = await call('POST', 'admin/auth/refresh', {
      auth: false,
      headers: { cookie },
    });
    token = refreshed.data.accessToken;
    const usedCookie = cookie;
    await call('POST', 'admin/auth/logout', {
      auth: false,
      headers: { cookie },
    });
    assert.equal(
      (
        await call('POST', 'admin/auth/refresh', {
          status: 401,
          auth: false,
          headers: { cookie: usedCookie },
        })
      ).success,
      false,
    );
    assert.equal(
      (await call('GET', 'admin/auth/me', { status: 401 })).code,
      'AUTH_SESSION_REVOKED',
    );
  });
  process.stdout.write(
    `\nSMOKE OK: ${results.length}/${results.length} steps passed\n`,
  );
} catch {
  process.stdout.write(
    `\nSMOKE FAILED at step ${step}: ${results.filter(([, , state]) => state === 'PASS').length} passed\n`,
  );
  process.exitCode = 1;
}
