import { randomUUID } from 'node:crypto';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { RecordStatus, Role } from '../../src/database/entities/enums.js';
import { User } from '../../src/database/entities/user.entity.js';
import { STRONG_PASSWORD, TestApp } from '../setup/app-harness.js';

const ADMIN_PASSWORD = 'Admin-Initial-Credential-2026';

describe('RBAC and user management (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let superAdmin: Awaited<ReturnType<TestApp['actor']>>;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  let counter = 0;
  const email = (prefix: string) =>
    `${prefix}-${(counter += 1)}-${randomUUID().slice(0, 6)}@example.test`;

  const createLearner = async (
    token = admin.token,
    body: Record<string, unknown> = {},
  ) => {
    const response = await t.post('/admin/users', {
      token,
      body: { fullName: 'Nguyen Van A', email: email('learner'), ...body },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.data as {
      id: string;
      email: string;
      status: string;
      role: string;
    };
  };
  const audit = (action: string, targetId: string) =>
    t.source.getRepository(AuditLog).find({ where: { action, targetId } });

  beforeAll(async () => {
    t = await TestApp.create();
    superAdmin = await t.actor({
      role: Role.SUPER_ADMIN,
      fullName: 'Root Admin',
    });
    admin = await t.actor({ role: Role.ADMIN, fullName: 'Content Admin' });
  });
  afterAll(async () => {
    await t?.dispose();
  });

  describe('create user', () => {
    it('creates a learner with server-controlled fields, no credentials and an audit row', async () => {
      const response = await t.post('/admin/users', {
        token: admin.token,
        body: {
          fullName: '  Nguyen   Van A ',
          email: ' Nguyen.Van.A@Example.TEST ',
        },
      });
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        success: true,
        statusCode: 201,
        code: 'USER_CREATED',
        message: 'Tạo người dùng thành công.',
        data: {
          fullName: 'Nguyen Van A',
          email: 'nguyen.van.a@example.test',
          role: 'LEARNER',
          status: 'ACTIVE',
          hasPassword: false,
          mustChangePassword: false,
        },
      });
      expect(JSON.stringify(response.body)).not.toMatch(
        /passwordHash|password_hash|initialPassword/,
      );
      const row = await t.source
        .getRepository(User)
        .findOneByOrFail({ id: response.body.data.id });
      expect(row.createdBy).toBe(admin.id);
      expect(row.passwordHash).toBeUndefined(); // select:false → never loaded by default
      const logs = await audit('USER_CREATED', response.body.data.id);
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ actorId: admin.id });
      expect(logs[0]!.requestId).toBe(response.body.requestId);
    });

    it('rejects invalid email and short names with field errors', async () => {
      const response = await t.post('/admin/users', {
        token: admin.token,
        body: { fullName: 'A', email: 'not-an-email' },
      });
      expect(response.status).toBe(422);
      expect(response.body.code).toBe('VALIDATION_FAILED');
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'email', code: 'INVALID_EMAIL' }),
          expect.objectContaining({
            field: 'fullName',
            code: 'VALUE_TOO_SHORT',
          }),
        ]),
      );
      const missing = await t.post('/admin/users', {
        token: admin.token,
        body: {},
      });
      expect(missing.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'fullName',
            code: 'REQUIRED_FIELD',
            message: 'Họ và tên không được để trống.',
          }),
          expect.objectContaining({ field: 'email', code: 'REQUIRED_FIELD' }),
        ]),
      );
    });

    it('rejects duplicate emails case-insensitively with 409', async () => {
      const learner = await createLearner();
      const duplicate = await t.post('/admin/users', {
        token: admin.token,
        body: { fullName: 'Someone Else', email: learner.email.toUpperCase() },
      });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe('USER_EMAIL_ALREADY_EXISTS');
      expect(duplicate.body.errors[0]).toMatchObject({ field: 'email' });
    });

    it('rejects unexpected / system-controlled fields (mass assignment)', async () => {
      for (const extra of [
        { id: randomUUID() },
        { passwordHash: 'x' },
        { authVersion: 99 },
        { createdBy: randomUUID() },
        { createdAt: '2020-01-01' },
        { archivedAt: '2020-01-01' },
        { mustChangePassword: true },
      ]) {
        const response = await t.post('/admin/users', {
          token: admin.token,
          body: { fullName: 'Mass Assign', email: email('mass'), ...extra },
        });
        expect(response.status).toBe(422);
        expect(response.body.errors).toContainEqual(
          expect.objectContaining({
            field: Object.keys(extra)[0],
            code: 'UNKNOWN_FIELD',
          }),
        );
      }
    });

    it('ADMIN may create learners only; SUPER_ADMIN is never creatable', async () => {
      const asAdmin = await t.post('/admin/users', {
        token: admin.token,
        body: {
          fullName: 'Wannabe Admin',
          email: email('wannabe'),
          role: 'ADMIN',
          initialPassword: ADMIN_PASSWORD,
        },
      });
      expect(asAdmin.status).toBe(403);
      expect(asAdmin.body.code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
      for (const token of [admin.token, superAdmin.token]) {
        const response = await t.post('/admin/users', {
          token,
          body: {
            fullName: 'Root Wannabe',
            email: email('root'),
            role: 'SUPER_ADMIN',
            initialPassword: ADMIN_PASSWORD,
          },
        });
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
      }
      const unknownRole = await t.post('/admin/users', {
        token: superAdmin.token,
        body: { fullName: 'Bogus Role', email: email('bogus'), role: 'GOD' },
      });
      expect(unknownRole.status).toBe(422);
    });

    it('SUPER_ADMIN creates an ADMIN only with a strong initial password and forced change', async () => {
      const missing = await t.post('/admin/users', {
        token: superAdmin.token,
        body: { fullName: 'New Admin', email: email('na'), role: 'ADMIN' },
      });
      expect(missing.status).toBe(422);
      expect(missing.body.errors).toContainEqual(
        expect.objectContaining({
          field: 'initialPassword',
          code: 'REQUIRED_FIELD',
        }),
      );
      for (const weak of ['short', 'password123456', 'admin123@']) {
        const response = await t.post('/admin/users', {
          token: superAdmin.token,
          body: {
            fullName: 'New Admin',
            email: email('weak'),
            role: 'ADMIN',
            initialPassword: weak,
          },
        });
        expect([422]).toContain(response.status);
      }
      const newEmail = email('goodadmin');
      const created = await t.post('/admin/users', {
        token: superAdmin.token,
        body: {
          fullName: 'Good Admin',
          email: newEmail,
          role: 'ADMIN',
          initialPassword: ADMIN_PASSWORD,
        },
      });
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        role: 'ADMIN',
        hasPassword: true,
        mustChangePassword: true,
      });
      expect(JSON.stringify(created.body)).not.toContain(ADMIN_PASSWORD);
      const login = await t.post('/admin/auth/login', {
        body: { email: newEmail, password: ADMIN_PASSWORD },
      });
      expect(login.status).toBe(200);
      expect(login.body.data.requiresPasswordChange).toBe(true);
      const blocked = await t.get('/admin/users', {
        token: login.body.data.accessToken,
      });
      expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const logs = await t.source.getRepository(AuditLog).find({
        where: { action: 'USER_CREATED', targetId: created.body.data.id },
      });
      expect(JSON.stringify(logs)).not.toContain(ADMIN_PASSWORD);
    });

    it('refuses an initial password for learners (passwordless in Phase 1)', async () => {
      const response = await t.post('/admin/users', {
        token: admin.token,
        body: {
          fullName: 'Learner Pw',
          email: email('lpw'),
          initialPassword: ADMIN_PASSWORD,
        },
      });
      expect(response.status).toBe(422);
      expect(response.body.errors[0]).toMatchObject({
        field: 'initialPassword',
        code: 'NOT_ALLOWED_FOR_ROLE',
      });
    });
  });

  describe('account activity and permissions', () => {
    it('lists both administrator roles by last sign-in for SUPER_ADMIN only', async () => {
      const root = await t.actor({ role: Role.SUPER_ADMIN });
      const admin = await t.actor({ role: Role.ADMIN });
      const query = { accountType: 'admin', sortBy: 'lastLoginAt' };
      const result = await t.get('/admin/users', { token: root.token, query });
      expect(result.status).toBe(200);
      expect(result.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: root.id,
            role: Role.SUPER_ADMIN,
            lastLoginAt: expect.any(String),
          }),
          expect.objectContaining({
            id: admin.id,
            role: Role.ADMIN,
            updatedAt: expect.any(String),
          }),
        ]),
      );
      const limited = await t.get('/admin/users', {
        token: admin.token,
        query,
      });
      expect(limited.status).toBe(200);
      expect(limited.body.data).toEqual([]);
    });

    it('returns permissions from the server role policy', async () => {
      const admin = await t.actor({ role: Role.ADMIN });
      const response = await t.get('/admin/roles', { token: admin.token });
      expect(response.status).toBe(200);
      expect(response.body.data).toEqual(
        expect.arrayContaining([
          {
            role: Role.SUPER_ADMIN,
            permissions: expect.arrayContaining([
              'admins:read',
              'admins:assign-role',
            ]),
          },
          {
            role: Role.ADMIN,
            permissions: expect.not.arrayContaining(['admins:assign-role']),
          },
          { role: Role.LEARNER, permissions: [] },
        ]),
      );
      expect((await t.get('/admin/roles')).status).toBe(401);
    });
  });

  describe('list, search, filter, sort, paginate', () => {
    let tag: string;
    beforeAll(async () => {
      tag = `Zeta${randomUUID().slice(0, 6)}`;
      for (const [index, name] of [
        'Alice',
        'Bob',
        'Carol',
        'Dave',
        'Erin',
      ].entries())
        await createLearner(admin.token, {
          fullName: `${tag} ${name}`,
          email: `${tag.toLowerCase()}.${name.toLowerCase()}@example.test`,
          status: index % 2 === 0 ? 'ACTIVE' : 'INACTIVE',
        });
    });

    it('paginates with the §13.3 meta and a request-scoped default order', async () => {
      const response = await t.get('/admin/users', {
        token: admin.token,
        query: { search: tag, limit: 10 },
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        code: 'USERS_FETCHED',
        statusCode: 200,
      });
      expect(response.body.data).toHaveLength(5);
      expect(response.body.meta.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 5,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      });
      expect(response.body.meta.sorting).toEqual({
        sortBy: 'createdAt',
        sortOrder: 'DESC',
      });
      expect(response.body.meta.filters).toMatchObject({ search: tag });
      const page2 = await t.get('/admin/users', {
        token: admin.token,
        query: { search: tag, limit: 10, page: 2 },
      });
      expect(page2.body.data).toEqual([]);
      expect(page2.body.meta.pagination).toMatchObject({
        totalItems: 5,
        hasPreviousPage: true,
        hasNextPage: false,
      });
    });

    it('searches by name and by email (case-insensitive, literal wildcards)', async () => {
      const byName = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `${tag.toLowerCase()} carol` },
      });
      expect(
        byName.body.data.map((user: { fullName: string }) => user.fullName),
      ).toEqual([`${tag} Carol`]);
      const byEmail = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `${tag.toLowerCase()}.dave@` },
      });
      expect(byEmail.body.data).toHaveLength(1);
      const wildcard = await t.get('/admin/users', {
        token: admin.token,
        query: { search: '%' },
      });
      expect(wildcard.body.data).toEqual([]);
      const underscore = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `${tag}_` },
      });
      expect(underscore.body.data).toEqual([]);
    });

    it('filters by status and sorts by whitelisted fields only', async () => {
      const inactive = await t.get('/admin/users', {
        token: admin.token,
        query: { search: tag, status: 'INACTIVE' },
      });
      expect(inactive.body.data).toHaveLength(2);
      expect(
        inactive.body.data.every(
          (user: { status: string }) => user.status === 'INACTIVE',
        ),
      ).toBe(true);
      const sorted = await t.get('/admin/users', {
        token: admin.token,
        query: { search: tag, sortBy: 'fullName', sortOrder: 'asc' },
      });
      const names = sorted.body.data.map(
        (user: { fullName: string }) => user.fullName,
      );
      expect(names).toEqual(
        [...names].sort((a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)),
      );
      expect(sorted.body.meta.sorting).toEqual({
        sortBy: 'fullName',
        sortOrder: 'ASC',
      });
      const injection = await t.get('/admin/users', {
        token: admin.token,
        query: { sortBy: 'createdAt; DROP TABLE users;--' },
      });
      expect(injection.status).toBe(422);
      expect(
        (
          await t.get('/admin/users', {
            token: admin.token,
            query: { sortOrder: 'SIDEWAYS' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get('/admin/users', {
            token: admin.token,
            query: { limit: 1000 },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get('/admin/users', {
            token: admin.token,
            query: { page: 0 },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get('/admin/users', {
            token: admin.token,
            query: { status: 'DELETED' },
          })
        ).status,
      ).toBe(422);
    });

    it('treats SQL injection in search as plain text', async () => {
      const response = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `' OR '1'='1'; DROP TABLE users;--` },
      });
      expect(response.status).toBe(200);
      expect(response.body.data).toEqual([]);
      expect((await t.get('/admin/users', { token: admin.token })).status).toBe(
        200,
      );
    });

    it('hides administrators from ADMIN (list, role filter, direct id) but not from SUPER_ADMIN', async () => {
      const asAdmin = await t.get('/admin/users', {
        token: admin.token,
        query: { limit: 100 },
      });
      expect(
        asAdmin.body.data.every(
          (user: { role: string }) => user.role === 'LEARNER',
        ),
      ).toBe(true);
      const filtered = await t.get('/admin/users', {
        token: admin.token,
        query: { role: 'ADMIN' },
      });
      expect(filtered.status).toBe(200);
      expect(filtered.body.data).toEqual([]);
      const filteredSuper = await t.get('/admin/users', {
        token: admin.token,
        query: { role: 'SUPER_ADMIN' },
      });
      expect(filteredSuper.body.data).toEqual([]);
      const direct = await t.get(`/admin/users/${superAdmin.id}`, {
        token: admin.token,
      });
      expect(direct.status).toBe(404);
      expect(direct.body.code).toBe('USER_NOT_FOUND');
      const asSuper = await t.get('/admin/users', {
        token: superAdmin.token,
        query: { role: 'ADMIN', limit: 100 },
      });
      expect(
        asSuper.body.data.some((user: { id: string }) => user.id === admin.id),
      ).toBe(true);
      expect(
        (
          await t.get(`/admin/users/${superAdmin.id}`, {
            token: superAdmin.token,
          })
        ).status,
      ).toBe(200);
    });

    it('excludes archived users unless requested and reports lastLoginAt/credential readiness', async () => {
      const learner = await createLearner(admin.token, {
        fullName: `${tag} Archived`,
      });
      await t.delete(`/admin/users/${learner.id}`, { token: admin.token });
      const normal = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `${tag} Archived` },
      });
      expect(normal.body.data).toEqual([]);
      const archived = await t.get('/admin/users', {
        token: admin.token,
        query: { search: `${tag} Archived`, status: 'ARCHIVED' },
      });
      expect(archived.body.data).toHaveLength(1);
      const mine = await t.get(`/admin/users/${admin.id}`, {
        token: superAdmin.token,
      });
      expect(mine.body.data).toMatchObject({ hasPassword: true });
      expect(mine.body.data.lastLoginAt).not.toBeNull();
    });

    it('returns a 400 for malformed ids and 404 for unknown ones', async () => {
      const malformed = await t.get('/admin/users/not-a-uuid', {
        token: admin.token,
      });
      expect(malformed.status).toBe(400);
      expect(malformed.body.code).toBe('BAD_REQUEST');
      const unknown = await t.get(`/admin/users/${randomUUID()}`, {
        token: admin.token,
      });
      expect(unknown.status).toBe(404);
      expect(unknown.body.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('update, status, archive, restore', () => {
    it('updates profile fields only; role/status/credentials need dedicated operations', async () => {
      const learner = await createLearner();
      const newEmail = email('updated');
      const response = await t.patch(`/admin/users/${learner.id}`, {
        token: admin.token,
        body: { fullName: 'Tran Thi B', email: newEmail },
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        code: 'USER_UPDATED',
        data: { fullName: 'Tran Thi B', email: newEmail },
      });
      for (const extra of [
        { role: 'ADMIN' },
        { status: 'INACTIVE' },
        { passwordHash: 'x' },
        { authVersion: 5 },
        { id: randomUUID() },
      ]) {
        const rejected = await t.patch(`/admin/users/${learner.id}`, {
          token: admin.token,
          body: extra,
        });
        expect(rejected.status).toBe(422);
        expect(rejected.body.errors[0].code).toBe('UNKNOWN_FIELD');
      }
      const stored = await t.source
        .getRepository(User)
        .findOneByOrFail({ id: learner.id });
      expect(stored).toMatchObject({
        role: 'LEARNER',
        status: 'ACTIVE',
        authVersion: 0,
      });
      const logs = await audit('USER_UPDATED', learner.id);
      expect(logs).toHaveLength(1);
      expect(logs[0]!.beforeValue).toMatchObject({ fullName: 'Nguyen Van A' });
    });

    it('rejects updating to another account’s email but allows keeping its own', async () => {
      const first = await createLearner();
      const second = await createLearner();
      const clash = await t.patch(`/admin/users/${second.id}`, {
        token: admin.token,
        body: { email: first.email.toUpperCase() },
      });
      expect(clash.status).toBe(409);
      expect(clash.body.code).toBe('USER_EMAIL_ALREADY_EXISTS');
      const same = await t.patch(`/admin/users/${second.id}`, {
        token: admin.token,
        body: { email: second.email, fullName: 'Same Mail' },
      });
      expect(same.status).toBe(200);
    });

    it('deactivates and reactivates; deactivation cuts live access immediately', async () => {
      const learner = await createLearner();
      const off = await t.patch(`/admin/users/${learner.id}/status`, {
        token: admin.token,
        body: {
          status: 'INACTIVE',
          reason: 'Administrative account deactivation',
        },
      });
      expect(off.status).toBe(200);
      expect(off.body).toMatchObject({
        code: 'USER_STATUS_CHANGED',
        data: { status: 'INACTIVE' },
      });
      const logs = await audit('USER_STATUS_CHANGED', learner.id);
      expect(logs[0]).toMatchObject({ actorId: admin.id });
      expect(logs[0]!.metadata).toMatchObject({
        reason: 'Administrative account deactivation',
      });
      const same = await t.patch(`/admin/users/${learner.id}/status`, {
        token: admin.token,
        body: { status: 'INACTIVE' },
      });
      expect(same.status).toBe(422);
      expect(same.body.code).toBe('USER_INVALID_STATUS');
      const on = await t.patch(`/admin/users/${learner.id}/status`, {
        token: admin.token,
        body: { status: 'ACTIVE' },
      });
      expect(on.body.data.status).toBe('ACTIVE');
      const archivedStatus = await t.patch(
        `/admin/users/${learner.id}/status`,
        { token: admin.token, body: { status: 'ARCHIVED' } },
      );
      expect(archivedStatus.status).toBe(422);
    });

    it('deactivating an administrator revokes their sessions and blocks login', async () => {
      const target = await t.actor({ role: Role.ADMIN });
      const off = await t.patch(`/admin/users/${target.id}/status`, {
        token: superAdmin.token,
        body: { status: 'INACTIVE' },
      });
      expect(off.status).toBe(200);
      expect(
        (await t.get('/admin/auth/me', { token: target.token })).status,
      ).toBe(401);
      expect(
        (await t.post('/admin/auth/refresh', { cookie: target.cookie })).status,
      ).toBe(401);
      const login = await t.post('/admin/auth/login', {
        body: { email: target.email, password: target.password },
      });
      expect(login.body.code).toBe('ACCOUNT_INACTIVE');
      const live: unknown[] = await t.source.query(
        'SELECT 1 FROM auth_sessions WHERE user_id = $1 AND revoked_at IS NULL',
        [target.id],
      );
      expect(live).toHaveLength(0);
    });

    it('archives softly: record kept, sessions revoked, login blocked, audit kept; then restores', async () => {
      const target = await t.actor({ role: Role.ADMIN });
      const archived = await t.delete(`/admin/users/${target.id}`, {
        token: superAdmin.token,
      });
      expect(archived.status).toBe(200);
      expect(archived.body).toMatchObject({
        code: 'USER_ARCHIVED',
        data: { status: 'ARCHIVED' },
      });
      expect(archived.body.data.archivedAt).toEqual(expect.any(String));
      expect(
        (await t.get('/admin/auth/me', { token: target.token })).status,
      ).toBe(401);
      expect(
        (
          await t.post('/admin/auth/login', {
            body: { email: target.email, password: target.password },
          })
        ).body.code,
      ).toBe('ACCOUNT_ARCHIVED');
      expect(
        await t.source.getRepository(User).existsBy({ id: target.id }),
      ).toBe(true);
      const again = await t.delete(`/admin/users/${target.id}`, {
        token: superAdmin.token,
      });
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('USER_ARCHIVED');
      const edit = await t.patch(`/admin/users/${target.id}`, {
        token: superAdmin.token,
        body: { fullName: 'Nope Nope' },
      });
      expect(edit.body.code).toBe('USER_ARCHIVED');
      const restored = await t.post(`/admin/users/${target.id}/restore`, {
        token: superAdmin.token,
      });
      expect(restored.status).toBe(200);
      // Administrators never come back active without a password rotation.
      expect(restored.body.data).toMatchObject({
        status: 'INACTIVE',
        mustChangePassword: true,
        archivedAt: null,
      });
      expect(
        (
          await t.post('/admin/auth/login', {
            body: { email: target.email, password: target.password },
          })
        ).body.code,
      ).toBe('ACCOUNT_INACTIVE');
      expect((await audit('USER_ARCHIVED', target.id)).length).toBe(1);
      expect((await audit('USER_RESTORED', target.id)).length).toBe(1);
      const notArchived = await t.post(`/admin/users/${target.id}/restore`, {
        token: superAdmin.token,
      });
      expect(notArchived.body.code).toBe('USER_INVALID_STATUS');
    });

    it('restores a learner as ACTIVE by default or as requested', async () => {
      const learner = await createLearner();
      await t.delete(`/admin/users/${learner.id}`, { token: admin.token });
      const restored = await t.post(`/admin/users/${learner.id}/restore`, {
        token: admin.token,
        body: {},
      });
      expect(restored.body.data.status).toBe('ACTIVE');
      await t.delete(`/admin/users/${learner.id}`, { token: admin.token });
      const inactive = await t.post(`/admin/users/${learner.id}/restore`, {
        token: admin.token,
        body: { status: 'INACTIVE' },
      });
      expect(inactive.body.data.status).toBe('INACTIVE');
    });
  });

  describe('privilege boundaries', () => {
    it('ADMIN cannot modify, deactivate, archive or restore administrators (looks like 404)', async () => {
      const otherAdmin = await t.createUser({ role: Role.ADMIN });
      for (const target of [superAdmin.id, otherAdmin.id]) {
        expect(
          (
            await t.patch(`/admin/users/${target}`, {
              token: admin.token,
              body: { fullName: 'Hacked Name' },
            })
          ).status,
        ).toBe(404);
        expect(
          (
            await t.patch(`/admin/users/${target}/status`, {
              token: admin.token,
              body: { status: 'INACTIVE' },
            })
          ).status,
        ).toBe(404);
        expect(
          (await t.delete(`/admin/users/${target}`, { token: admin.token }))
            .status,
        ).toBe(404);
        expect(
          (
            await t.post(`/admin/users/${target}/restore`, {
              token: admin.token,
            })
          ).status,
        ).toBe(404);
      }
      expect(
        await t.source
          .getRepository(User)
          .findOneByOrFail({ id: superAdmin.id }),
      ).toMatchObject({ status: 'ACTIVE', role: 'SUPER_ADMIN' });
    });

    it('ADMIN cannot assign roles (permission) and SUPER_ADMIN is never assignable', async () => {
      const learner = await createLearner();
      const byAdmin = await t.patch(`/admin/users/${learner.id}/role`, {
        token: admin.token,
        body: { role: 'ADMIN' },
      });
      expect(byAdmin.status).toBe(403);
      expect(byAdmin.body.code).toBe('ACCESS_FORBIDDEN');
      const toSuper = await t.patch(`/admin/users/${learner.id}/role`, {
        token: superAdmin.token,
        body: { role: 'SUPER_ADMIN' },
      });
      expect(toSuper.status).toBe(403);
      expect(toSuper.body.code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
      expect(
        (await t.source.getRepository(User).findOneByOrFail({ id: learner.id }))
          .role,
      ).toBe('LEARNER');
    });

    it('SUPER_ADMIN promotes a learner to ADMIN (needs credentials) and demotes back; sessions are invalidated', async () => {
      const learner = await createLearner();
      const noCredential = await t.patch(`/admin/users/${learner.id}/role`, {
        token: superAdmin.token,
        body: { role: 'ADMIN' },
      });
      expect(noCredential.status).toBe(422);
      expect(noCredential.body.errors[0]).toMatchObject({
        field: 'initialPassword',
        code: 'REQUIRED_FIELD',
      });
      const promoted = await t.patch(`/admin/users/${learner.id}/role`, {
        token: superAdmin.token,
        body: {
          role: 'ADMIN',
          reason: 'Assigned content administration responsibility',
          initialPassword: ADMIN_PASSWORD,
        },
      });
      expect(promoted.status).toBe(200);
      expect(promoted.body).toMatchObject({
        code: 'USER_ROLE_CHANGED',
        data: { role: 'ADMIN', hasPassword: true, mustChangePassword: true },
      });
      const logs = await audit('USER_ROLE_CHANGED', learner.id);
      expect(logs[0]).toMatchObject({ actorId: superAdmin.id });
      expect(logs[0]!.beforeValue).toEqual({ role: 'LEARNER' });
      expect(JSON.stringify(logs)).not.toContain(ADMIN_PASSWORD);
      const session = await t.login({
        email: learner.email,
        password: ADMIN_PASSWORD,
      });
      expect(session.response.status).toBe(200);
      const same = await t.patch(`/admin/users/${learner.id}/role`, {
        token: superAdmin.token,
        body: { role: 'ADMIN' },
      });
      expect(same.body.code).toBe('USER_ROLE_CONFLICT');
      const demoted = await t.patch(`/admin/users/${learner.id}/role`, {
        token: superAdmin.token,
        body: { role: 'LEARNER' },
      });
      expect(demoted.status).toBe(200);
      // Stale privileges die immediately: the pre-demotion token is useless.
      expect(
        (await t.get('/admin/auth/me', { token: session.token })).status,
      ).toBe(401);
      expect(
        (await t.post('/admin/auth/refresh', { cookie: session.cookie }))
          .status,
      ).toBe(401);
    });

    it('drops the administrator credential on demotion: re-promotion needs a fresh initial password', async () => {
      const learner = await createLearner(superAdmin.token);
      const promote = (body: Record<string, unknown>) =>
        t.patch(`/admin/users/${learner.id}/role`, {
          token: superAdmin.token,
          body,
        });
      expect(
        (await promote({ role: 'ADMIN', initialPassword: ADMIN_PASSWORD }))
          .status,
      ).toBe(200);
      expect((await promote({ role: 'LEARNER' })).body.data).toMatchObject({
        role: 'LEARNER',
        hasPassword: false,
      });
      const again = await promote({ role: 'ADMIN' });
      expect(again.status).toBe(422);
      expect(again.body.errors[0]).toMatchObject({
        field: 'initialPassword',
        code: 'REQUIRED_FIELD',
      });
      expect(
        (
          await t.post('/admin/auth/login', {
            body: { email: learner.email, password: ADMIN_PASSWORD },
          })
        ).status,
      ).toBe(401);
    });

    it('bulk status reports hidden administrators exactly like missing ids', async () => {
      const learner = await createLearner();
      const hidden = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [learner.id, superAdmin.id], status: 'INACTIVE' },
      });
      const missing = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [learner.id, randomUUID()], status: 'INACTIVE' },
      });
      expect(hidden.status).toBe(missing.status);
      expect(
        hidden.body.errors.map((error: { field: string; code: string }) => [
          error.field,
          error.code,
        ]),
      ).toEqual(
        missing.body.errors.map((error: { field: string; code: string }) => [
          error.field,
          error.code,
        ]),
      );
    });

    it('prevents self role change, self status change, self archive and changing a SUPER_ADMIN role', async () => {
      const secondSuper = await t.actor({ role: Role.SUPER_ADMIN });
      expect(
        (
          await t.patch(`/admin/users/${secondSuper.id}/role`, {
            token: secondSuper.token,
            body: { role: 'ADMIN' },
          })
        ).body.code,
      ).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
      expect(
        (
          await t.patch(`/admin/users/${secondSuper.id}/status`, {
            token: secondSuper.token,
            body: { status: 'INACTIVE' },
          })
        ).body.code,
      ).toBe('ADMIN_PROTECTED');
      expect(
        (
          await t.delete(`/admin/users/${secondSuper.id}`, {
            token: secondSuper.token,
          })
        ).body.code,
      ).toBe('ADMIN_PROTECTED');
      const demote = await t.patch(`/admin/users/${secondSuper.id}/role`, {
        token: superAdmin.token,
        body: { role: 'ADMIN' },
      });
      expect(demote.status).toBe(403);
      expect(demote.body.code).toBe('ADMIN_PROTECTED');
      expect(
        (await t.get('/admin/auth/me', { token: secondSuper.token })).status,
      ).toBe(200);
    });
  });

  describe('last SUPER_ADMIN protection', () => {
    it('refuses self deactivation/archival, so a sole SUPER_ADMIN cannot lock the system out', async () => {
      const arena = await TestApp.create();
      try {
        const only = await arena.actor({ role: Role.SUPER_ADMIN });
        for (const response of [
          await arena.patch(`/admin/users/${only.id}/status`, {
            token: only.token,
            body: { status: 'INACTIVE' },
          }),
          await arena.delete(`/admin/users/${only.id}`, { token: only.token }),
          await arena.patch(`/admin/users/${only.id}/role`, {
            token: only.token,
            body: { role: 'ADMIN' },
          }),
        ])
          expect(response.status).toBe(403);
        expect(
          (await arena.get('/admin/auth/me', { token: only.token })).status,
        ).toBe(200);
      } finally {
        await arena.dispose();
      }
    });

    it('serializes concurrent mutual deactivation: exactly one wins and one SUPER_ADMIN stays active', async () => {
      const arena = await TestApp.create();
      try {
        const a = await arena.actor({ role: Role.SUPER_ADMIN });
        const b = await arena.actor({ role: Role.SUPER_ADMIN });
        const [first, second] = await Promise.all([
          arena.patch(`/admin/users/${b.id}/status`, {
            token: a.token,
            body: { status: 'INACTIVE' },
          }),
          arena.patch(`/admin/users/${a.id}/status`, {
            token: b.token,
            body: { status: 'INACTIVE' },
          }),
        ]);
        const results = [first, second].sort((x, y) => x.status - y.status);
        expect(results[0]!.status).toBe(200);
        // The loser either reached the service first (409 last-SUPER_ADMIN guard) or its
        // session was already revoked by the winner (401/403); never a second success.
        expect([401, 403, 409]).toContain(results[1]!.status);
        if (results[1]!.status === 409)
          expect(results[1]!.body.code).toBe('LAST_SUPER_ADMIN_PROTECTED');
        const rows: Array<{ count: string }> = await arena.source.query(
          `SELECT count(*) FROM users WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE'`,
        );
        expect(Number(rows[0]!.count)).toBe(1);
      } finally {
        await arena.dispose();
      }
    });

    it('serializes concurrent mutual archival the same way', async () => {
      const arena = await TestApp.create();
      try {
        const a = await arena.actor({ role: Role.SUPER_ADMIN });
        const b = await arena.actor({ role: Role.SUPER_ADMIN });
        const [first, second] = await Promise.all([
          arena.delete(`/admin/users/${b.id}`, { token: a.token }),
          arena.delete(`/admin/users/${a.id}`, { token: b.token }),
        ]);
        const codes = [first, second]
          .map((response) => response.status)
          .sort((x, y) => x - y);
        expect(codes[0]).toBe(200);
        expect([401, 403, 409]).toContain(codes[1]);
        const rows: Array<{ count: string }> = await arena.source.query(
          `SELECT count(*) FROM users WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE'`,
        );
        expect(Number(rows[0]!.count)).toBe(1);
      } finally {
        await arena.dispose();
      }
    });

    it('bulk operations refuse a batch that includes the actor and keep every target untouched', async () => {
      const arena = await TestApp.create();
      try {
        const only = await arena.actor({ role: Role.SUPER_ADMIN });
        const peer = await arena.createUser({ role: Role.SUPER_ADMIN });
        const withSelf = await arena.post('/admin/users/bulk-status', {
          token: only.token,
          body: { userIds: [peer.id, only.id], status: 'INACTIVE' },
        });
        expect(withSelf.body.code).toBe('ADMIN_PROTECTED');
        expect(
          (
            await arena.source
              .getRepository(User)
              .findOneByOrFail({ id: peer.id })
          ).status,
        ).toBe('ACTIVE');
        const ok = await arena.post('/admin/users/bulk-status', {
          token: only.token,
          body: { userIds: [peer.id], status: 'INACTIVE' },
        });
        expect(ok.status).toBe(200);
        expect(ok.body.data.affectedCount).toBe(1);
      } finally {
        await arena.dispose();
      }
    });
  });

  describe('bulk status update', () => {
    it('updates several learners atomically and reports affected ids', async () => {
      const learners = await Promise.all([
        createLearner(),
        createLearner(),
        createLearner(),
      ]);
      const ids = learners.map((learner) => learner.id);
      const response = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: ids, status: 'INACTIVE', reason: 'Cleanup' },
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        code: 'USERS_BULK_STATUS_UPDATED',
        data: { affectedCount: 3 },
      });
      expect(response.body.data.updatedIds.sort()).toEqual([...ids].sort());
      const rows = await t.source
        .getRepository(User)
        .findBy(ids.map((id) => ({ id })));
      expect(rows.every((row) => row.status === RecordStatus.INACTIVE)).toBe(
        true,
      );
      const again = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: ids, status: 'INACTIVE' },
      });
      expect(again.body.data).toMatchObject({
        affectedCount: 0,
        updatedIds: [],
      });
      const logs = await t.source.getRepository(AuditLog).find({
        where: {
          action: 'USER_STATUS_CHANGED',
          requestId: response.body.requestId,
        },
      });
      expect(logs).toHaveLength(1);
      expect(
        (logs[0]!.metadata as { updatedIds: string[] }).updatedIds.length,
      ).toBe(3);
    });

    it('is all-or-nothing: one unknown, hidden, archived or self target aborts the batch', async () => {
      const [a, b] = await Promise.all([createLearner(), createLearner()]);
      const archived = await createLearner();
      await t.delete(`/admin/users/${archived.id}`, { token: admin.token });
      const attempts: Array<[string[], number, string]> = [
        [[a.id, b.id, randomUUID()], 404, 'USER_NOT_FOUND'],
        [[a.id, superAdmin.id], 404, 'USER_NOT_FOUND'],
        [[a.id, archived.id], 409, 'USER_ARCHIVED'],
        [[a.id, admin.id], 404, 'USER_NOT_FOUND'],
      ];
      for (const [userIds, status, code] of attempts) {
        const response = await t.post('/admin/users/bulk-status', {
          token: admin.token,
          body: { userIds, status: 'INACTIVE' },
        });
        expect(response.status).toBe(status);
        expect(response.body.code).toBe(code);
        const stored = await t.source
          .getRepository(User)
          .findOneByOrFail({ id: a.id });
        expect(stored.status).toBe(RecordStatus.ACTIVE);
      }
    });

    it('validates ids, duplicates, batch size and status', async () => {
      const learner = await createLearner();
      const duplicates = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [learner.id, learner.id], status: 'INACTIVE' },
      });
      expect(duplicates.status).toBe(422);
      const empty = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [], status: 'INACTIVE' },
      });
      expect(empty.status).toBe(422);
      const tooMany = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: {
          userIds: Array.from({ length: 101 }, () => randomUUID()),
          status: 'INACTIVE',
        },
      });
      expect(tooMany.status).toBe(422);
      expect(tooMany.body.errors[0].code).toBe('ARRAY_TOO_LONG');
      const badId = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: ['nope'], status: 'INACTIVE' },
      });
      expect(badId.body.errors[0]).toMatchObject({ field: 'userIds[0]' });
      const archivedStatus = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [learner.id], status: 'ARCHIVED' },
      });
      expect(archivedStatus.status).toBe(422);
    });

    it('does not shadow `:id` routes: bulk-status is a static route', async () => {
      const response = await t.post('/admin/users/bulk-status', {
        token: admin.token,
        body: { userIds: [randomUUID()], status: 'INACTIVE' },
      });
      expect(response.status).toBe(404);
      expect(response.body.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('authorization of the endpoints themselves', () => {
    it('rejects anonymous callers on every user endpoint', async () => {
      const id = randomUUID();
      const calls = [
        t.get('/admin/users'),
        t.post('/admin/users', { body: {} }),
        t.get(`/admin/users/${id}`),
        t.patch(`/admin/users/${id}`, { body: {} }),
        t.patch(`/admin/users/${id}/status`, { body: {} }),
        t.patch(`/admin/users/${id}/role`, { body: {} }),
        t.delete(`/admin/users/${id}`),
        t.post(`/admin/users/${id}/restore`),
        t.post('/admin/users/bulk-status', { body: {} }),
      ];
      for (const response of await Promise.all(calls)) {
        expect(response.status).toBe(401);
        expect(response.body.code).toBe('AUTH_UNAUTHORIZED');
      }
    });

    it('never lets a learner act through a forged-but-validly-signed token', async () => {
      const learner = await t.createUser({
        role: Role.LEARNER,
        password: STRONG_PASSWORD,
      });
      const { JwtService } = await import('@nestjs/jwt');
      const familyId = randomUUID();
      await t.source.query(
        `INSERT INTO auth_sessions (id, user_id, token_hash, family_id, expires_at) VALUES ($1, $2, $3, $1, now() + interval '1 hour')`,
        [familyId, learner.id, randomUUID().replaceAll('-', '').repeat(2)],
      );
      const token = await new JwtService().signAsync(
        {
          sub: learner.id,
          sid: familyId,
          role: 'LEARNER',
          authVersion: 0,
          jti: randomUUID(),
        },
        {
          secret: t.env.JWT_ACCESS_SECRET,
          issuer: t.env.JWT_ISSUER,
          audience: t.env.JWT_AUDIENCE,
        },
      );
      for (const path of ['/admin/users', '/admin/auth/me']) {
        const response = await t.get(path, { token });
        expect(response.status).toBe(401);
      }
    });
  });
});
