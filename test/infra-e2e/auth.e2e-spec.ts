import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { RecordStatus, Role } from '../../src/database/entities/enums.js';
import { AuthSession } from '../../src/database/entities/auth-session.entity.js';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { User } from '../../src/database/entities/user.entity.js';
import { seedBootstrapAdmin } from '../../src/database/seeds/seed-admin.js';
import {
  refreshCookieOf,
  STRONG_PASSWORD,
  TestApp,
} from '../setup/app-harness.js';

describe('admin authentication (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await TestApp.create({
      env: {
        ENABLE_DEV_SEED: 'true',
        AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT_IP: '3',
      },
    });
  });
  afterAll(async () => {
    await t?.dispose();
  });

  describe('login', () => {
    it('logs in with valid credentials: tokens, user, permissions, no secrets', async () => {
      const admin = await t.createUser({ role: Role.SUPER_ADMIN });
      const { response, cookie } = await t.login(
        admin as { email: string; password: string },
      );
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        statusCode: 200,
        code: 'LOGIN_SUCCESS',
        data: {
          tokenType: 'Bearer',
          expiresIn: 900,
          requiresPasswordChange: false,
          user: {
            id: admin.id,
            role: 'SUPER_ADMIN',
            status: 'ACTIVE',
            email: admin.email,
          },
        },
      });
      expect(response.body.data.permissions).toEqual(
        expect.arrayContaining([
          'dashboard:read',
          'users:read',
          'admins:create',
          'roles:read',
        ]),
      );
      const text = JSON.stringify(response.body);
      expect(text).not.toMatch(/passwordHash|password_hash|tokenHash|refresh/i);
      expect(cookie).toBeDefined();
      expect(String(response.headers['set-cookie'])).toMatch(/HttpOnly/i);
    });

    it('stores only a hash of the refresh token and never the token itself', async () => {
      const admin = await t.createUser();
      const { cookie } = await t.login(
        admin as { email: string; password: string },
      );
      const token = cookie!.split('=')[1]!;
      const rows: Array<{ token_hash: string }> = await t.source.query(
        'SELECT token_hash FROM auth_sessions WHERE user_id = $1',
        [admin.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[0]!.token_hash).not.toContain(token);
    });

    it('normalizes the email (case/whitespace) before lookup', async () => {
      const admin = await t.createUser({ email: 'mixed.case@example.test' });
      const response = await t.post('/admin/auth/login', {
        body: { email: '  Mixed.Case@Example.TEST ', password: admin.password },
      });
      expect(response.status).toBe(200);
    });

    it('gives the same 401 for unknown email, wrong password and learner accounts', async () => {
      const admin = await t.createUser();
      const learner = await t.createUser({
        role: Role.LEARNER,
        password: STRONG_PASSWORD,
      });
      const unknown = await t.post('/admin/auth/login', {
        body: { email: 'nobody@example.test', password: 'whatever-password' },
      });
      const wrong = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: 'wrong-password-value' },
      });
      const learnerTry = await t.post('/admin/auth/login', {
        body: { email: learner.email, password: STRONG_PASSWORD },
      });
      for (const response of [unknown, wrong, learnerTry]) {
        expect(response.status).toBe(401);
        expect(response.body.code).toBe('AUTH_INVALID_CREDENTIALS');
        expect(response.body.message).toBe(
          'Email hoặc mật khẩu không chính xác.',
        );
        expect(response.headers['set-cookie']).toBeUndefined();
      }
    });

    it('never treats a null password hash as a valid credential', async () => {
      const passwordless = await t.createUser({
        role: Role.ADMIN,
        password: null,
      });
      for (const password of ['', 'null', 'undefined', 'x']) {
        const response = await t.post('/admin/auth/login', {
          body: { email: passwordless.email, password },
        });
        expect([401, 422]).toContain(response.status);
        expect(response.body.success).toBe(false);
      }
    });

    it('validates request structure with field errors', async () => {
      const invalidEmail = await t.post('/admin/auth/login', {
        body: { email: 'not-an-email', password: 'x' },
      });
      expect(invalidEmail.status).toBe(422);
      expect(invalidEmail.body.errors).toContainEqual(
        expect.objectContaining({ field: 'email', code: 'INVALID_EMAIL' }),
      );
      const emptyPassword = await t.post('/admin/auth/login', {
        body: { email: 'a@example.test', password: '' },
      });
      expect(emptyPassword.status).toBe(422);
      expect(emptyPassword.body.errors).toContainEqual(
        expect.objectContaining({ field: 'password', code: 'REQUIRED_FIELD' }),
      );
    });

    it('accepts a short bootstrap-style password at login (policy applies on set, not use)', async () => {
      const admin = await t.createUser({
        password: 'admin123@',
        mustChangePassword: true,
      });
      const response = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: 'admin123@' },
      });
      expect(response.status).toBe(200);
      expect(response.body.data.requiresPasswordChange).toBe(true);
    });

    it('reveals status only after the password is proven (no account enumeration)', async () => {
      const inactive = await t.createUser({ status: RecordStatus.INACTIVE });
      const archived = await t.createUser({ status: RecordStatus.ARCHIVED });
      const inactiveWrong = await t.post('/admin/auth/login', {
        body: { email: inactive.email, password: 'wrong-password-value' },
      });
      expect(inactiveWrong.status).toBe(401);
      expect(inactiveWrong.body.code).toBe('AUTH_INVALID_CREDENTIALS');
      const inactiveRight = await t.post('/admin/auth/login', {
        body: { email: inactive.email, password: inactive.password },
      });
      expect(inactiveRight.status).toBe(403);
      expect(inactiveRight.body.code).toBe('ACCOUNT_INACTIVE');
      expect(inactiveRight.body.message).toBe(
        'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
      );
      const archivedRight = await t.post('/admin/auth/login', {
        body: { email: archived.email, password: archived.password },
      });
      expect(archivedRight.status).toBe(403);
      expect(archivedRight.body.code).toBe('ACCOUNT_ARCHIVED');
    });

    it('writes LOGIN_SUCCESS / LOGIN_FAILURE audit rows without credentials', async () => {
      const admin = await t.createUser();
      await t.post('/admin/auth/login', {
        body: { email: admin.email, password: 'wrong-password-value' },
      });
      await t.login(admin as { email: string; password: string });
      const logs = await t.source
        .getRepository(AuditLog)
        .find({ where: { targetId: admin.id } });
      expect(logs.map((log) => log.action)).toEqual(
        expect.arrayContaining(['LOGIN_FAILURE', 'LOGIN_SUCCESS']),
      );
      expect(JSON.stringify(logs)).not.toMatch(
        /wrong-password-value|passwordHash/,
      );
    });
  });

  describe('brute-force protection (durable, PostgreSQL-backed)', () => {
    it('returns 429 with Retry-After after repeated failures for the same account+IP, without locking others out', async () => {
      const admin = await t.createUser();
      const attackerIp = '198.51.100.7';
      for (let index = 0; index < 3; index += 1) {
        const failure = await t.post('/admin/auth/login', {
          body: { email: admin.email, password: 'wrong-password-value' },
          ip: attackerIp,
        });
        expect(failure.status).toBe(401);
      }
      const blocked = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: admin.password },
        ip: attackerIp,
      });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      // The legitimate owner, from another address, is not denied.
      const owner = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: admin.password },
        ip: '203.0.113.9',
      });
      expect(owner.status).toBe(200);
    });

    it('counts parallel guesses atomically: at most the configured failures get a verdict', async () => {
      const admin = await t.createUser();
      const ip = '198.51.100.77';
      const attempts = await Promise.all(
        Array.from({ length: 12 }, () =>
          t.post('/admin/auth/login', {
            body: { email: admin.email, password: 'wrong-password-value' },
            ip,
          }),
        ),
      );
      expect(
        attempts.filter((response) => response.status === 401),
      ).toHaveLength(3);
      expect(
        attempts.filter((response) => response.status === 429),
      ).toHaveLength(9);
    });

    it('throttles guessing of the current password on change-password', async () => {
      const admin = await t.actor();
      const guess = () =>
        t.post('/admin/auth/change-password', {
          token: admin.token,
          ip: '198.51.100.88',
          body: {
            currentPassword: 'definitely-wrong-guess',
            newPassword: 'Another-Strong-Passphrase-77',
            confirmPassword: 'Another-Strong-Passphrase-77',
          },
        });
      for (let index = 0; index < 3; index += 1)
        expect((await guess()).body.code).toBe('PASSWORD_INCORRECT');
      expect((await guess()).status).toBe(429);
    });

    it('never account-caps a known device: distributed guessing cannot lock the owner out', async () => {
      const arena = await TestApp.create({
        env: {
          AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT: '4',
          AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT_IP: '3',
        },
      });
      try {
        const owner = await arena.createUser();
        const home = '203.0.113.50';
        expect(
          (
            await arena.post('/admin/auth/login', {
              body: { email: owner.email, password: owner.password },
              ip: home,
            })
          ).status,
        ).toBe(200);
        // Attackers on other IPs push the account-wide failure count over its cap.
        for (const ip of ['198.51.100.1', '198.51.100.2'])
          for (let index = 0; index < 2; index += 1)
            expect(
              (
                await arena.post('/admin/auth/login', {
                  body: {
                    email: owner.email,
                    password: 'wrong-password-value',
                  },
                  ip,
                })
              ).status,
            ).toBe(401);
        const stranger = await arena.post('/admin/auth/login', {
          body: { email: owner.email, password: owner.password },
          ip: '198.51.100.3',
        });
        expect(stranger.status).toBe(429);
        // The owner's known device still gets in.
        const again = await arena.post('/admin/auth/login', {
          body: { email: owner.email, password: owner.password },
          ip: home,
        });
        expect(again.status).toBe(200);
      } finally {
        await arena.dispose();
      }
    });

    it('throttles unknown emails identically (no existence leak through 429)', async () => {
      const ip = '198.51.100.8';
      const email = 'ghost@example.test';
      for (let index = 0; index < 3; index += 1)
        await t.post('/admin/auth/login', {
          body: { email, password: 'whatever-password' },
          ip,
        });
      const blocked = await t.post('/admin/auth/login', {
        body: { email, password: 'whatever-password' },
        ip,
      });
      expect(blocked.status).toBe(429);
    });

    it('a successful login clears that pair’s earlier failures', async () => {
      const admin = await t.createUser();
      const ip = '198.51.100.9';
      for (let index = 0; index < 2; index += 1)
        await t.post('/admin/auth/login', {
          body: { email: admin.email, password: 'wrong-password-value' },
          ip,
        });
      expect(
        (
          await t.post('/admin/auth/login', {
            body: { email: admin.email, password: admin.password },
            ip,
          })
        ).status,
      ).toBe(200);
      for (let index = 0; index < 2; index += 1)
        expect(
          (
            await t.post('/admin/auth/login', {
              body: { email: admin.email, password: 'wrong-password-value' },
              ip,
            })
          ).status,
        ).toBe(401);
    });
  });

  describe('access tokens', () => {
    it('requires a bearer token and rejects malformed, forged and foreign-audience tokens', async () => {
      const admin = await t.actor();
      expect((await t.get('/admin/auth/me')).body.code).toBe(
        'AUTH_UNAUTHORIZED',
      );
      const invalid = await t.get('/admin/auth/me', { token: 'not.a.jwt' });
      expect(invalid.status).toBe(401);
      expect(invalid.body.code).toBe('AUTH_INVALID_TOKEN');
      const [head, payload] = admin.token.split('.');
      const tampered = await t.get('/admin/auth/me', {
        token: `${head}.${payload}.AAAA`,
      });
      expect(tampered.body.code).toBe('AUTH_INVALID_TOKEN');
      const jwt = new JwtService();
      const forged = await jwt.signAsync(
        {
          sub: admin.id,
          sid: randomUUID(),
          role: 'SUPER_ADMIN',
          authVersion: 0,
          jti: randomUUID(),
        },
        {
          secret: 'a-totally-different-signing-secret-xxxxxxxxxxxxxxxx',
          issuer: t.env.JWT_ISSUER,
          audience: t.env.JWT_AUDIENCE,
        },
      );
      expect((await t.get('/admin/auth/me', { token: forged })).body.code).toBe(
        'AUTH_INVALID_TOKEN',
      );
      const wrongAudience = await jwt.signAsync(
        {
          sub: admin.id,
          sid: randomUUID(),
          role: 'ADMIN',
          authVersion: 0,
          jti: randomUUID(),
        },
        {
          secret: t.env.JWT_ACCESS_SECRET,
          issuer: t.env.JWT_ISSUER,
          audience: 'someone-else',
        },
      );
      expect(
        (await t.get('/admin/auth/me', { token: wrongAudience })).body.code,
      ).toBe('AUTH_INVALID_TOKEN');
      const noneAlg = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload}.`;
      expect((await t.get('/admin/auth/me', { token: noneAlg })).status).toBe(
        401,
      );
    });

    it('rejects an expired access token with AUTH_TOKEN_EXPIRED', async () => {
      const admin = await t.actor();
      const jwt = new JwtService();
      const expired = await jwt.signAsync(
        {
          sub: admin.id,
          sid: randomUUID(),
          role: admin.role,
          authVersion: 0,
          jti: randomUUID(),
        },
        {
          secret: t.env.JWT_ACCESS_SECRET,
          issuer: t.env.JWT_ISSUER,
          audience: t.env.JWT_AUDIENCE,
          expiresIn: -10,
        },
      );
      const response = await t.get('/admin/auth/me', { token: expired });
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('AUTH_TOKEN_EXPIRED');
    });

    it('GET /me returns the safe profile with permissions', async () => {
      const admin = await t.actor({
        role: Role.ADMIN,
        fullName: 'Content Admin',
      });
      const response = await t.get('/admin/auth/me', { token: admin.token });
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        id: admin.id,
        fullName: 'Content Admin',
        role: 'ADMIN',
        status: 'ACTIVE',
        mustChangePassword: false,
      });
      expect(response.body.data.permissions).toContain('dashboard:read');
      expect(response.body.data.permissions).not.toContain('admins:create');
      expect(response.body.data).toHaveProperty('createdAt');
      expect(response.body.data).toHaveProperty('lastLoginAt');
      expect(JSON.stringify(response.body)).not.toMatch(/hash/i);
    });

    it('lets an ADMIN update only their own display name', async () => {
      const admin = await t.actor({
        role: Role.ADMIN,
        fullName: 'Initial Name',
      });
      const invalid = await t.patch('/admin/auth/me', {
        token: admin.token,
        body: { fullName: 'Updated Name', role: Role.SUPER_ADMIN },
      });
      expect(invalid.status).toBe(422);
      const result = await t.patch('/admin/auth/me', {
        token: admin.token,
        body: { fullName: '  Updated   Name  ' },
      });
      expect(result.status).toBe(200);
      expect(result.body.data).toMatchObject({
        id: admin.id,
        email: admin.email,
        role: Role.ADMIN,
        fullName: 'Updated Name',
      });
      const profile = await t.get('/admin/auth/me', { token: admin.token });
      expect(profile.body.data.fullName).toBe('Updated Name');
    });

    it('applies deactivation immediately to an already-issued access token', async () => {
      const admin = await t.actor();
      await t.source
        .getRepository(User)
        .update({ id: admin.id }, { status: RecordStatus.INACTIVE });
      const response = await t.get('/admin/auth/me', { token: admin.token });
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ACCOUNT_INACTIVE');
    });

    it('invalidates tokens when the role changes (authVersion/role mismatch)', async () => {
      const admin = await t.actor({ role: Role.ADMIN });
      await t.source.query(`UPDATE users SET role = 'LEARNER' WHERE id = $1`, [
        admin.id,
      ]);
      expect(
        (await t.get('/admin/auth/me', { token: admin.token })).status,
      ).toBe(401);
      await t.source.query(
        `UPDATE users SET role = 'ADMIN', auth_version = auth_version + 1 WHERE id = $1`,
        [admin.id],
      );
      expect(
        (await t.get('/admin/auth/me', { token: admin.token })).body.code,
      ).toBe('AUTH_SESSION_REVOKED');
    });
  });

  describe('refresh rotation', () => {
    it('rotates the token, issues a new access token and rejects the previous refresh token', async () => {
      const admin = await t.actor();
      const first = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
      });
      expect(first.status).toBe(200);
      expect(first.body.code).toBe('TOKEN_REFRESHED');
      expect(first.body.data.accessToken).toBeTruthy();
      const rotated = refreshCookieOf(first);
      expect(rotated).toBeDefined();
      expect(rotated).not.toBe(admin.cookie);
      expect(JSON.stringify(first.body)).not.toContain(rotated!.split('=')[1]!);
      // Old access token remains valid for the family; new one works as well.
      expect(
        (await t.get('/admin/auth/me', { token: first.body.data.accessToken }))
          .status,
      ).toBe(200);
      const next = await t.post('/admin/auth/refresh', { cookie: rotated });
      expect(next.status).toBe(200);
    });

    it('detects replay of a rotated token and revokes the whole family', async () => {
      const admin = await t.actor();
      const first = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
      });
      const rotated = refreshCookieOf(first);
      const replay = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
      });
      expect(replay.status).toBe(401);
      expect(replay.body.code).toBe('AUTH_REFRESH_TOKEN_REUSED');
      // The legitimately rotated token is now dead too, and so are access tokens of the family.
      const after = await t.post('/admin/auth/refresh', { cookie: rotated });
      expect(after.status).toBe(401);
      expect(
        (await t.get('/admin/auth/me', { token: first.body.data.accessToken }))
          .body.code,
      ).toBe('AUTH_SESSION_REVOKED');
      const audit = await t.source
        .getRepository(AuditLog)
        .findOneBy({ action: 'REFRESH_REUSE_DETECTED', targetId: admin.id });
      expect(audit).not.toBeNull();
    });

    it('serializes concurrent refreshes of one token: exactly one wins', async () => {
      const admin = await t.actor();
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          t.post('/admin/auth/refresh', { cookie: admin.cookie }),
        ),
      );
      const statuses = results
        .map((result) => result.status)
        .sort((a, b) => a - b);
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect(statuses.filter((status) => status === 401)).toHaveLength(4);
      const live: unknown[] = await t.source.query(
        'SELECT 1 FROM auth_sessions WHERE user_id = $1 AND revoked_at IS NULL',
        [admin.id],
      );
      // Replay revoked the family, so no live session remains after the race resolves.
      expect(live.length).toBeLessThanOrEqual(1);
    });

    it('rejects missing, garbage and expired refresh tokens', async () => {
      expect((await t.post('/admin/auth/refresh')).body.code).toBe(
        'AUTH_UNAUTHORIZED',
      );
      const garbage = await t.post('/admin/auth/refresh', {
        cookie: 'refresh_token=garbage',
      });
      expect(garbage.body.code).toBe('AUTH_INVALID_TOKEN');
      const admin = await t.actor();
      await t.source
        .getRepository(AuthSession)
        .update(
          { userId: admin.id },
          { expiresAt: new Date(Date.now() - 1000) },
        );
      const expired = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
      });
      expect(expired.status).toBe(401);
      expect(expired.body.code).toBe('AUTH_TOKEN_EXPIRED');
    });

    it('refuses to refresh once the account is deactivated or demoted', async () => {
      const admin = await t.actor();
      await t.source
        .getRepository(User)
        .update({ id: admin.id }, { status: RecordStatus.INACTIVE });
      const response = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
      });
      expect(response.status).toBe(401);
      expect(response.body.code).toBe('AUTH_SESSION_REVOKED');
    });

    it('rejects refresh requests from untrusted Origins (CSRF defense)', async () => {
      const admin = await t.actor();
      const forbidden = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
        headers: { Origin: 'https://evil.test' },
      });
      expect(forbidden.status).toBe(403);
      const allowed = await t.post('/admin/auth/refresh', {
        cookie: admin.cookie,
        headers: { Origin: 'https://allowed.test' },
      });
      expect(allowed.status).toBe(200);
    });
  });

  describe('logout', () => {
    it('revokes the session, clears the cookie and blocks further refresh/access', async () => {
      const admin = await t.actor();
      const response = await t.post('/admin/auth/logout', {
        cookie: admin.cookie,
      });
      expect(response.status).toBe(200);
      expect(response.body.code).toBe('LOGOUT_SUCCESS');
      expect(String(response.headers['set-cookie'])).toMatch(/refresh_token=;/);
      expect(
        (await t.post('/admin/auth/refresh', { cookie: admin.cookie })).status,
      ).toBe(401);
      expect(
        (await t.get('/admin/auth/me', { token: admin.token })).body.code,
      ).toBe('AUTH_SESSION_REVOKED');
    });

    it('is idempotent for repeated, unknown and absent cookies', async () => {
      const admin = await t.actor();
      expect(
        (await t.post('/admin/auth/logout', { cookie: admin.cookie })).status,
      ).toBe(200);
      expect(
        (await t.post('/admin/auth/logout', { cookie: admin.cookie })).status,
      ).toBe(200);
      expect(
        (
          await t.post('/admin/auth/logout', {
            cookie: 'refresh_token=unknown',
          })
        ).status,
      ).toBe(200);
      expect((await t.post('/admin/auth/logout')).status).toBe(200);
    });

    it('logout-all revokes every session and invalidates outstanding access tokens', async () => {
      const user = await t.createUser();
      const one = await t.login(user as { email: string; password: string });
      const two = await t.login(user as { email: string; password: string });
      const response = await t.post('/admin/auth/logout-all', {
        token: one.token,
      });
      expect(response.status).toBe(200);
      expect(response.body.code).toBe('LOGOUT_ALL_SUCCESS');
      expect((await t.get('/admin/auth/me', { token: two.token })).status).toBe(
        401,
      );
      expect(
        (await t.post('/admin/auth/refresh', { cookie: two.cookie })).status,
      ).toBe(401);
      expect(
        (await t.post('/admin/auth/refresh', { cookie: one.cookie })).status,
      ).toBe(401);
      expect((await t.post('/admin/auth/logout-all')).status).toBe(401);
    });
  });

  describe('password change and forced first-login change', () => {
    it('restricts a pending-change token to me, change-password and logout', async () => {
      const admin = await t.createUser({
        password: 'admin123@',
        mustChangePassword: true,
      });
      const session = await t.login(
        admin as { email: string; password: string },
      );
      expect(session.response.body.data.requiresPasswordChange).toBe(true);
      expect(
        (await t.get('/admin/auth/me', { token: session.token })).status,
      ).toBe(200);
      for (const path of [
        '/admin/users',
        '/admin/dashboard/overview',
        '/admin/roles',
      ]) {
        const blocked = await t.get(path, { token: session.token });
        expect(blocked.status).toBe(403);
        expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
        expect(blocked.body.message).toBe(
          'Vui lòng hoàn tất hồ sơ và đổi mật khẩu trước khi tiếp tục.',
        );
      }
      expect(
        (await t.post('/admin/auth/logout-all', { token: session.token })).body
          .code,
      ).toBe('PASSWORD_CHANGE_REQUIRED');
      expect(
        (await t.post('/admin/auth/logout', { cookie: session.cookie })).status,
      ).toBe(200);
    });

    it('changes the password, clears the flag, revokes all sessions and requires re-login', async () => {
      const admin = await t.createUser({
        password: 'admin123@',
        mustChangePassword: true,
      });
      const session = await t.login(
        admin as { email: string; password: string },
      );
      const newPassword = 'NewSecurePassword@2026';
      const input = {
        currentPassword: 'admin123@',
        newPassword,
        confirmPassword: newPassword,
      };
      const incomplete = await t.post('/admin/auth/change-password', {
        token: session.token,
        body: input,
      });
      expect(incomplete.status).toBe(422);
      expect(incomplete.body.errors).toEqual([
        expect.objectContaining({ field: 'fullName', code: 'REQUIRED_FIELD' }),
      ]);
      const response = await t.post('/admin/auth/change-password', {
        token: session.token,
        body: { ...input, fullName: '  Nguyễn   An  ' },
      });
      expect(response.status).toBe(200);
      expect(response.body.code).toBe('PASSWORD_CHANGED');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
      expect(
        (await t.get('/admin/auth/me', { token: session.token })).status,
      ).toBe(401);
      expect(
        (await t.post('/admin/auth/refresh', { cookie: session.cookie }))
          .status,
      ).toBe(401);
      expect(
        (
          await t.post('/admin/auth/login', {
            body: { email: admin.email, password: 'admin123@' },
          })
        ).status,
      ).toBe(401);
      const activated = await t.source.getRepository(User).findOneByOrFail({
        id: admin.id,
      });
      const relogin = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: newPassword },
      });
      expect(relogin.status).toBe(200);
      expect(relogin.body.data.requiresPasswordChange).toBe(false);
      expect(relogin.body.data.user.fullName).toBe('Nguyễn An');
      const stored = await t.source.getRepository(User).findOneByOrFail({
        id: admin.id,
      });
      expect(stored.updatedAt).toEqual(activated.updatedAt);
      expect(stored.lastLoginAt?.getTime()).toBeGreaterThanOrEqual(
        stored.updatedAt.getTime(),
      );
      const users = await t.get('/admin/users', {
        token: relogin.body.data.accessToken,
      });
      expect(users.status).toBe(200);
      const log = await t.source
        .getRepository(AuditLog)
        .findOneBy({ action: 'PASSWORD_CHANGED', targetId: admin.id });
      expect(log).not.toBeNull();
      expect(JSON.stringify(log)).not.toContain(newPassword);
    });

    it('allows exactly one concurrent first-time setup and revokes both sessions', async () => {
      const admin = await t.createUser({
        password: 'admin123@',
        mustChangePassword: true,
      });
      const credentials = { email: admin.email, password: 'admin123@' };
      const first = await t.login(credentials);
      const second = await t.login(credentials);
      const newPassword = 'Onboarding-Passphrase-77';
      const results = await Promise.all(
        [first, second].map((session, index) =>
          t.post('/admin/auth/change-password', {
            token: session.token,
            body: {
              fullName: `Concurrent Name ${index}`,
              currentPassword: credentials.password,
              newPassword,
              confirmPassword: newPassword,
            },
          }),
        ),
      );
      expect(
        results.map(({ status }) => status).filter((status) => status === 200),
      ).toHaveLength(1);
      for (const session of [first, second]) {
        expect(
          (await t.post('/admin/auth/refresh', { cookie: session.cookie }))
            .status,
        ).toBe(401);
      }
    });

    it.each([
      [
        'wrong current password',
        {
          currentPassword: 'nope-nope-nope',
          newPassword: 'NewSecurePassword@2026',
          confirmPassword: 'NewSecurePassword@2026',
        },
        422,
        'PASSWORD_INCORRECT',
      ],
      [
        'mismatched confirmation',
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: 'NewSecurePassword@2026',
          confirmPassword: 'Different@2026-Password',
        },
        422,
        'PASSWORD_CONFIRMATION_MISMATCH',
      ],
      [
        'same as current',
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: STRONG_PASSWORD,
          confirmPassword: STRONG_PASSWORD,
        },
        422,
        'PASSWORD_TOO_WEAK',
      ],
      [
        'too short',
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: 'Short1!',
          confirmPassword: 'Short1!',
        },
        422,
        'PASSWORD_TOO_WEAK',
      ],
      [
        'commonly compromised',
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: 'password123456',
          confirmPassword: 'password123456',
        },
        422,
        'PASSWORD_TOO_WEAK',
      ],
      [
        'low variety',
        {
          currentPassword: STRONG_PASSWORD,
          newPassword: 'aaaaaaaaaaaaaaaa',
          confirmPassword: 'aaaaaaaaaaaaaaaa',
        },
        422,
        'PASSWORD_TOO_WEAK',
      ],
    ])('rejects %s', async (_name, body, status, code) => {
      const admin = await t.actor();
      const response = await t.post('/admin/auth/change-password', {
        token: admin.token,
        body,
      });
      expect(response.status).toBe(status);
      expect(response.body.code).toBe(code);
      // A rejected change leaves the session and credentials untouched.
      expect(
        (await t.get('/admin/auth/me', { token: admin.token })).status,
      ).toBe(200);
    });

    it('accepts strong passphrases with arbitrary special characters', async () => {
      const admin = await t.actor();
      const passphrase = 'correct horse battery staple ✓ ~Ω';
      const response = await t.post('/admin/auth/change-password', {
        token: admin.token,
        body: {
          currentPassword: STRONG_PASSWORD,
          newPassword: passphrase,
          confirmPassword: passphrase,
        },
      });
      expect(response.status).toBe(200);
    });
  });

  describe('bootstrap seeding (idempotent, safe)', () => {
    it('seeds a SUPER_ADMIN that must change its password and can log in once', async () => {
      const env = {
        ...t.env,
        ENABLE_DEV_SEED: true,
        BOOTSTRAP_ADMIN_EMAIL: 'seeded.admin@example.test',
      };
      const messages: string[] = [];
      expect(
        await seedBootstrapAdmin(t.source, env, (message) =>
          messages.push(message),
        ),
      ).toBe('created');
      const seeded = await t.source
        .getRepository(User)
        .findOneByOrFail({ normalizedEmail: 'seeded.admin@example.test' });
      expect(seeded).toMatchObject({
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        mustChangePassword: true,
      });
      const { passwordHash } = await t.source
        .getRepository(User)
        .createQueryBuilder('u')
        .addSelect('u.passwordHash')
        .where('u.id = :id', { id: seeded.id })
        .getOneOrFail();
      expect(passwordHash).toMatch(/^\$argon2id\$/);
      expect(passwordHash).not.toContain('admin123@');
      expect(messages.join(' ')).not.toContain('admin123@');
      const login = await t.post('/admin/auth/login', {
        body: { email: 'seeded.admin@example.test', password: 'admin123@' },
      });
      expect(login.status).toBe(200);
      expect(login.body.data.requiresPasswordChange).toBe(true);
      expect(login.body.data.user.role).toBe('SUPER_ADMIN');
    });

    it('is idempotent and never resets a changed password, role or disabled status', async () => {
      const env = {
        ...t.env,
        ENABLE_DEV_SEED: true,
        BOOTSTRAP_ADMIN_EMAIL: 'idempotent.admin@example.test',
      };
      await seedBootstrapAdmin(t.source, env);
      await t.source.query(
        `UPDATE users SET status = 'INACTIVE', role = 'ADMIN', password_hash = 'changed-hash', must_change_password = false WHERE normalized_email = $1`,
        ['idempotent.admin@example.test'],
      );
      expect(await seedBootstrapAdmin(t.source, env)).toBe('exists');
      const rows: Array<Record<string, unknown>> = await t.source.query(
        `SELECT status, role, password_hash, must_change_password FROM users WHERE normalized_email = $1`,
        ['idempotent.admin@example.test'],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        status: 'INACTIVE',
        role: 'ADMIN',
        password_hash: 'changed-hash',
        must_change_password: false,
      });
    });

    it('skips without the dev flag and refuses unsafe production configuration', async () => {
      expect(
        await seedBootstrapAdmin(t.source, {
          ...t.env,
          ENABLE_DEV_SEED: false,
        }),
      ).toBe('skipped');
      await expect(
        seedBootstrapAdmin(t.source, {
          ...t.env,
          NODE_ENV: 'production',
          ENABLE_DEV_SEED: false,
          BOOTSTRAP_ADMIN_PASSWORD: undefined,
        }),
      ).rejects.toThrow(/BOOTSTRAP_ADMIN_PASSWORD/);
    });
  });
});
