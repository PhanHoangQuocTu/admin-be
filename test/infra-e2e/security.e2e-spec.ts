import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { Role } from '../../src/database/entities/enums.js';
import { STRONG_PASSWORD, TestApp } from '../setup/app-harness.js';

const FORBIDDEN_KEYS =
  /"(passwordHash|password_hash|tokenHash|token_hash|refreshToken|refresh_token|authVersion|normalizedEmail|createdBy|updatedBy|archivedBy|fileHash|file_hash)"/;

describe('security verification (real PostgreSQL, production modules)', () => {
  describe('data exposure and logging', () => {
    let t: TestApp;
    let captured: string[];
    let writeSpy: ReturnType<typeof vi.spyOn>;

    beforeAll(async () => {
      t = await TestApp.create({
        categories: true,
        env: { LOG_LEVEL: 'debug' },
      });
    });
    afterAll(async () => {
      await t?.dispose();
    });
    beforeEach(() => {
      captured = [];
      writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(((
        chunk: string | Uint8Array,
      ) => {
        captured.push(String(chunk));
        return true;
      }) as never);
    });
    afterEach(() => {
      writeSpy.mockRestore();
    });

    it('never serializes password hashes, token hashes, refresh tokens or internal audit fields in API responses', async () => {
      const root = await t.actor({ role: Role.SUPER_ADMIN });
      const created = await t.post('/admin/users', {
        token: root.token,
        body: {
          fullName: 'Exposure Admin',
          email: `expo-${randomUUID().slice(0, 6)}@example.test`,
          role: 'ADMIN',
          initialPassword: 'Exposure-Initial-Secret-77',
        },
      });
      const learner = await t.post('/admin/users', {
        token: root.token,
        body: {
          fullName: 'Exposure Learner',
          email: `learn-${randomUUID().slice(0, 6)}@example.test`,
        },
      });
      const entry = await t.post('/admin/vocabulary', {
        token: root.token,
        body: {
          word: `expo-${randomUUID().slice(0, 6)}`,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/x/',
              meaningVi: 'a',
              examples: [{ exampleEn: 'A.', exampleVi: 'B.' }],
            },
          ],
        },
      });
      const csv = Buffer.from(
        'word,ipa_us,part_of_speech,meaning_vi,example_en,example_vi\nexpo2,/x/,noun,a,A.,B.\n',
      );
      const upload = await t.post('/admin/vocabulary-imports/uploads', {
        token: root.token,
        attach: { field: 'file', buffer: csv, filename: 'e.csv' },
      });
      const responses = [
        await t.login({ email: root.email, password: root.password }),
        { response: await t.get('/admin/auth/me', { token: root.token }) },
        { response: created },
        { response: learner },
        { response: await t.get('/admin/users', { token: root.token }) },
        {
          response: await t.get(`/admin/users/${created.body.data.id}`, {
            token: root.token,
          }),
        },
        { response: await t.get('/admin/vocabulary', { token: root.token }) },
        { response: entry },
        {
          response: await t.get(`/admin/vocabulary/${entry.body.data.id}`, {
            token: root.token,
          }),
        },
        {
          response: await t.get('/admin/vocabulary/categories', {
            token: root.token,
          }),
        },
        { response: upload },
        {
          response: await t.get(
            `/admin/vocabulary-imports/${upload.body.data.importBatchId}`,
            { token: root.token },
          ),
        },
        {
          response: await t.get('/admin/vocabulary-imports', {
            token: root.token,
          }),
        },
        {
          response: await t.get('/admin/dashboard/overview', {
            token: root.token,
          }),
        },
      ];
      for (const { response } of responses) {
        const text = JSON.stringify(response.body);
        expect(text, response.request.url).not.toMatch(FORBIDDEN_KEYS);
        expect(text).not.toContain('Exposure-Initial-Secret-77');
        expect(text).not.toMatch(/\$argon2/);
      }
      // The access token is the only credential in a login body; the refresh token is cookie-only.
      expect(JSON.stringify(responses[0]!.response.body)).not.toMatch(
        /refresh/i,
      );
    });

    it('never writes passwords, tokens, cookies, Authorization headers or request bodies to the logs', async () => {
      const root = await t.actor({ role: Role.SUPER_ADMIN });
      const secretNew = 'Brand-New-Logged-Secret-2026';
      await t.post('/admin/auth/login', {
        body: { email: root.email, password: 'Wrong-Logged-Password-1' },
        headers: { 'User-Agent': 'security-test' },
      });
      const session = await t.login({
        email: root.email,
        password: root.password,
      });
      await t.get('/admin/auth/me', { token: session.token });
      await t.post('/admin/users', {
        token: session.token,
        body: {
          fullName: 'Log Admin',
          email: `log-${randomUUID().slice(0, 6)}@example.test`,
          role: 'ADMIN',
          initialPassword: 'Logged-Initial-Secret-55',
        },
      });
      await t.post('/admin/auth/refresh', { cookie: session.cookie });
      await t.post('/admin/auth/change-password', {
        token: session.token,
        body: {
          currentPassword: root.password,
          newPassword: secretNew,
          confirmPassword: secretNew,
        },
      });
      await t.get('/admin/users', { token: 'not.a.valid.jwt' });
      const log = captured.join('');
      expect(log.length).toBeGreaterThan(0);
      for (const secret of [
        STRONG_PASSWORD,
        'Wrong-Logged-Password-1',
        secretNew,
        'Logged-Initial-Secret-55',
        session.token,
        session.cookie!.split('=')[1]!,
        'Bearer ',
        'refresh_token',
      ]) {
        expect(log, secret).not.toContain(secret);
      }
      expect(log).not.toMatch(
        /password"\s*:|authorization|set-cookie|\$argon2/i,
      );
      // Structured request logging is on, without bodies.
      expect(log).toContain('http_request');
    });

    it('does not leak the development seed password through Swagger/OpenAPI', async () => {
      const docs = await request(t.app.getHttpServer()).get('/docs-json');
      expect(docs.status).toBe(200);
      const text = JSON.stringify(docs.body);
      expect(text).not.toContain('admin123');
      expect(text).not.toMatch(/tuphan694/);
      expect(text).not.toMatch(/JWT_ACCESS_SECRET|phase1-test/);
      expect(
        Object.keys(docs.body.paths).some((path) =>
          path.includes('/admin/vocabulary-imports/uploads'),
        ),
      ).toBe(true);
      const upload =
        docs.body.paths['/api/v1/admin/vocabulary-imports/uploads'].post;
      expect(upload.requestBody.content['multipart/form-data']).toBeDefined();
    });
  });

  describe('request hardening', () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await TestApp.create({
        env: { AUTH_COOKIE_SECURE: 'true', AUTH_COOKIE_SAME_SITE: 'lax' },
      });
    });
    afterAll(async () => {
      await t?.dispose();
    });

    it('rejects oversized JSON bodies (413) and non-JSON bodies safely', async () => {
      const huge = await t.post('/admin/auth/login', {
        body: {
          email: 'a@example.test',
          password: 'x'.repeat(2 * 1024 * 1024),
        },
      });
      expect(huge.status).toBe(413);
      expect(huge.body.code).toBe('PAYLOAD_TOO_LARGE');
      const plain = await t.post('/admin/auth/login', {
        headers: { 'Content-Type': 'text/plain' },
        body: undefined,
      });
      expect([400, 422]).toContain(plain.status);
      expect(plain.body.success).toBe(false);
      const malformed = await t
        .post('/admin/auth/login', {
          headers: { 'Content-Type': 'application/json' },
          body: undefined,
        })
        .send('{"email":');
      expect(malformed.status).toBe(400);
    });

    it('ignores credentials in the query string and non-bearer schemes', async () => {
      const admin = await t.actor({ role: Role.ADMIN });
      expect(
        (
          await t.get('/admin/users', {
            query: { access_token: admin.token, token: admin.token },
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await t.get('/admin/users', {
            headers: {
              Authorization: `Basic ${Buffer.from('a:b').toString('base64')}`,
            },
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await t.get('/admin/users', {
            headers: { Authorization: `Token ${admin.token}` },
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await t.get('/admin/users', {
            headers: { Cookie: `access_token=${admin.token}` },
          })
        ).status,
      ).toBe(401);
      expect((await t.get('/admin/users', { token: admin.token })).status).toBe(
        200,
      );
    });

    it('applies the configured Secure/SameSite flags to the refresh cookie and keeps it HttpOnly and path-scoped', async () => {
      const admin = await t.createUser();
      const response = await t.post('/admin/auth/login', {
        body: { email: admin.email, password: admin.password },
      });
      const cookie = String(response.headers['set-cookie']);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/Secure/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toContain('Path=/api/v1/admin/auth');
      expect(cookie).toMatch(/Expires=/i);
    });

    it('sends security headers and hides the framework', async () => {
      const response = await t.get('/health');
      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['strict-transport-security']).toBeDefined();
      expect(response.headers['content-security-policy']).toBeDefined();
    });
  });

  describe('CORS with credentials', () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await TestApp.create({
        env: {
          APP_CORS_CREDENTIALS: 'true',
          APP_CORS_ORIGINS: 'https://admin.allowed.test',
        },
      });
    });
    afterAll(async () => {
      await t?.dispose();
    });

    it('allows credentials only for the exact trusted origin (never a wildcard)', async () => {
      const allowed = await t.call('post', '/admin/auth/refresh', {
        headers: { Origin: 'https://admin.allowed.test' },
      });
      expect(allowed.headers['access-control-allow-origin']).toBe(
        'https://admin.allowed.test',
      );
      expect(allowed.headers['access-control-allow-credentials']).toBe('true');
      const denied = await t.call('post', '/admin/auth/refresh', {
        headers: { Origin: 'https://evil.test' },
      });
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
      expect(
        denied.headers['access-control-allow-credentials'],
      ).toBeUndefined();
      expect(denied.status).toBe(403);
      const preflight = await t.call('post', '/admin/auth/login', {
        headers: {
          Origin: 'https://admin.allowed.test',
          'Access-Control-Request-Method': 'POST',
        },
      });
      expect(preflight.headers['access-control-allow-origin']).not.toBe('*');
    });

    it('exposes Content-Disposition for file downloads to the trusted origin', async () => {
      const admin = await t.actor({ role: Role.ADMIN });
      const response = await t.get('/admin/vocabulary/templates/csv', {
        token: admin.token,
        headers: { Origin: 'https://admin.allowed.test' },
      });
      expect(response.headers['access-control-expose-headers']).toContain(
        'Content-Disposition',
      );
    });
  });
});
