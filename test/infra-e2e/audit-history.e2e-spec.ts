import { randomUUID } from 'node:crypto';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { Role } from '../../src/database/entities/enums.js';
import type {
  AuditDetailDto,
  AuditPageDto,
} from '../../src/modules/audit/audit-history.dto.js';
import { STRONG_PASSWORD, TestApp } from '../setup/app-harness.js';

describe('account audit history (HTTP and PostgreSQL)', () => {
  const path = '/admin/audit-logs';
  let app: TestApp;
  let reader: Awaited<ReturnType<TestApp['actor']>>;

  beforeAll(async () => {
    app = await TestApp.create();
    reader = await app.actor({
      role: Role.SUPER_ADMIN,
      fullName: 'Audit Reader',
    });
  });
  afterAll(async () => {
    await app?.dispose();
  });

  async function list(query: Record<string, string | number> = {}) {
    const result = await app
      .get(path, { token: reader.token, query })
      .expect(200);
    return result.body.data as AuditPageDto;
  }
  async function detail(id: string) {
    const result = await app
      .get(`${path}/${id}`, { token: reader.token })
      .expect(200);
    return result.body.data as AuditDetailDto;
  }

  it('requires a SUPER_ADMIN for list and detail, including missing records', async () => {
    const admin = await app.actor();
    const id = randomUUID();
    for (const url of [path, `${path}/${id}`]) {
      await app.get(url).expect(401);
      await app.get(url, { token: admin.token }).expect(403);
    }
    await app.get(`${path}/${id}`, { token: reader.token }).expect(404);
    await app.get(`${path}/unknown`, { token: reader.token }).expect(400);
  });

  it('rejects invalid filters, dates, cursors and page sizes', async () => {
    for (const query of [
      { actorId: 'bad' },
      { targetId: 'bad' },
      { action: 'BAD' },
      { group: 'other' },
      { from: '2026-02-30T00:00:00Z' },
      { to: '2026-01-01' },
      { from: '2026-02-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
      { cursor: 'broken' },
      { limit: 0 },
      { limit: 101 },
      { extra: 'bad' },
    ] as Record<string, string | number>[]) {
      await app.get(path, { token: reader.token, query }).expect(422);
    }
  });

  it('reads creation, profile, role, status, archive and restore with event-time names', async () => {
    const actor = await app.actor({
      role: Role.SUPER_ADMIN,
      fullName: 'Original Operator',
    });
    const token = actor.token;
    const create = await app
      .post('/admin/users', {
        token,
        headers: { 'X-Request-Id': 'audit-create-fixture' },
        body: {
          fullName: 'Original Account',
          email: 'audit-created@example.test',
        },
      })
      .expect(201);
    const targetId = create.body.data.id as string;
    const url = `/admin/users/${targetId}`;
    await app
      .patch(url, { token, body: { fullName: 'Renamed Account' } })
      .expect(200);
    await app
      .patch(`${url}/role`, {
        token,
        body: { role: Role.ADMIN, initialPassword: STRONG_PASSWORD },
      })
      .expect(200);
    await app
      .patch(`${url}/status`, {
        token,
        body: { status: 'INACTIVE', reason: 'Account review' },
      })
      .expect(200);
    await app.delete(url, { token }).expect(200);
    await app.post(`${url}/restore`, { token, body: {} }).expect(200);
    await app
      .patch('/admin/auth/me', {
        token,
        body: { fullName: 'Renamed Operator' },
      })
      .expect(200);
    const { items } = await list({
      actorId: actor.id,
      targetId,
      group: 'management',
    });
    expect(items.map((row) => row.action)).toEqual([
      'USER_RESTORED',
      'USER_ARCHIVED',
      'USER_STATUS_CHANGED',
      'USER_ROLE_CHANGED',
      'USER_UPDATED',
      'USER_CREATED',
    ]);
    const createEvent = items[5]!;
    expect(createEvent).toMatchObject({
      createdRole: Role.LEARNER,
      actor: {
        id: actor.id,
        name: 'Original Operator',
        nameSource: 'snapshot',
      },
      target: {
        id: targetId,
        name: 'Original Account',
        nameSource: 'snapshot',
      },
    });
    expect(await detail(createEvent.id)).toMatchObject({
      requestId: 'audit-create-fixture',
    });
    expect((await detail(items[4]!.id)).changes).toContainEqual({
      field: 'fullName',
      before: 'Original Account',
      after: 'Renamed Account',
    });
    expect((await detail(items[3]!.id)).changes).toContainEqual({
      field: 'role',
      before: 'LEARNER',
      after: 'ADMIN',
    });
    expect(await detail(items[2]!.id)).toMatchObject({
      reason: 'Account review',
      changes: [{ field: 'status', before: 'ACTIVE', after: 'INACTIVE' }],
    });
    expect((await list({ group: 'security', targetId })).items).toEqual([]);
  });

  it('finds a bulk operation by each changed account and omits unchanged accounts', async () => {
    const users = await Promise.all(
      Array.from({ length: 3 }, () =>
        app.createUser({ role: Role.LEARNER, password: null }),
      ),
    );
    const [first, second, unchanged] = users.map((user) => user.id) as [
      string,
      string,
      string,
    ];
    await app
      .patch(`/admin/users/${unchanged}/status`, {
        token: reader.token,
        body: { status: 'INACTIVE' },
      })
      .expect(200);
    await app
      .post('/admin/users/bulk-status', {
        token: reader.token,
        body: {
          userIds: [first, second, unchanged],
          status: 'INACTIVE',
          reason: 'Bulk review',
        },
      })
      .expect(200);
    const { items } = await list({
      targetId: first,
      action: 'USER_STATUS_CHANGED',
    });
    expect(items).toHaveLength(1);
    const bulk = items[0]!;
    expect(bulk).toMatchObject({ target: null, affectedCount: 2 });
    expect((await list({ targetId: second })).items).toEqual([bulk]);
    expect(
      (await list({ targetId: unchanged })).items.map((item) => item.id),
    ).not.toContain(bulk.id);
    expect(await detail(bulk.id)).toMatchObject({
      reason: 'Bulk review',
      affectedIds: [first, second].sort(),
      changes: [{ field: 'status', before: 'ACTIVE', after: 'INACTIVE' }],
    });
  });

  it('preserves microseconds and UUID ties when newer events arrive between pages', async () => {
    const prefix = '2025-10-01T11:12:13.';
    const ids = Array.from({ length: 6 }, () => randomUUID()).sort();
    async function insert(id: string, fraction: string) {
      await app.source.query(
        `INSERT INTO audit_logs(id, action, target_type, created_at)
         VALUES ($1, 'LOGIN_FAILURE', 'USER', $2::timestamptz)`,
        [id, prefix + fraction + 'Z'],
      );
    }
    await insert(ids[0]!, '123458');
    await insert(ids[1]!, '123457');
    await insert(ids[2]!, '123457');
    await insert(ids[3]!, '123456');
    await insert(ids[4]!, '123451');
    const query = {
      action: 'LOGIN_FAILURE',
      group: 'security',
      from: prefix + '123455Z',
      to: prefix + '123461Z',
      limit: 2,
    };
    const first = await list(query);
    expect(first.items.map((event) => event.id)).toEqual([ids[0], ids[2]]);
    expect(first.nextCursor).toEqual(expect.any(String));
    await insert(ids[5]!, '123460');
    const second = await list({ ...query, cursor: first.nextCursor! });
    expect(second.items.map((event) => event.id)).toEqual([ids[1], ids[3]]);
    expect(second.nextCursor).toBeNull();
  });

  it('handles legacy records with missing snapshots, unknown targets and private fields', async () => {
    const id = randomUUID();
    const targetId = randomUUID();
    const privateMarker = 'audit-private-canary';
    await app.source.getRepository(AuditLog).insert({
      id,
      actorId: reader.id,
      action: 'USER_UPDATED',
      targetType: 'USER',
      targetId,
      beforeValue: {
        fullName: 'Former Name',
        passwordHash: privateMarker,
        nested: { cookie: privateMarker },
      },
      afterValue: {
        fullName: 'Recorded Name',
        accessToken: privateMarker,
        authVersion: 77,
      },
      metadata: { apiKey: privateMarker, rawBody: privateMarker },
      ipAddress: '192.0.2.123',
      userAgent: privateMarker,
    });
    const { items } = await list({ targetId });
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0]!).sort()).toEqual(
      [
        'action',
        'actor',
        'affectedCount',
        'createdAt',
        'createdRole',
        'group',
        'id',
        'target',
      ].sort(),
    );
    const record = await detail(id);
    expect(record).toMatchObject({
      actor: { id: reader.id, name: 'Audit Reader', nameSource: 'current' },
      target: { id: targetId, name: 'Recorded Name', nameSource: 'snapshot' },
      changes: [
        { field: 'fullName', before: 'Former Name', after: 'Recorded Name' },
      ],
    });
    const serialized = JSON.stringify([items, record]);
    for (const excluded of [
      privateMarker,
      '192.0.2.123',
      'authVersion',
      'passwordHash',
      'userAgent',
      'accessToken',
      'metadata',
      'beforeValue',
      'afterValue',
    ]) {
      expect(serialized).not.toContain(excluded);
    }
    const noName = randomUUID();
    await app.source.getRepository(AuditLog).insert({
      id: noName,
      action: 'USER_ARCHIVED',
      targetType: 'USER',
      targetId,
    });
    expect(await detail(noName)).toMatchObject({
      actor: null,
      target: { id: targetId, name: null, nameSource: null },
    });
  });

  it('rolls back a user mutation when its audit insert cannot commit', async () => {
    const email = 'audit-rollback@example.test';
    await app.source.query(
      `ALTER TABLE audit_logs ADD CONSTRAINT reject_fixture_event CHECK (request_id IS DISTINCT FROM 'audit-rollback-fixture')`,
    );
    try {
      await app
        .post('/admin/users', {
          token: reader.token,
          headers: { 'X-Request-Id': 'audit-rollback-fixture' },
          body: { fullName: 'Rollback Fixture', email },
        })
        .expect(500);
      expect(
        await app.source.query(
          'SELECT id FROM users WHERE normalized_email=$1',
          [email],
        ),
      ).toEqual([]);
      expect(
        await app.source
          .getRepository(AuditLog)
          .countBy({ requestId: 'audit-rollback-fixture' }),
      ).toBe(0);
    } finally {
      await app.source.query(
        'ALTER TABLE audit_logs DROP CONSTRAINT reject_fixture_event',
      );
    }
  });

  it('reads login, failure, logout, logout-all, password change and refresh reuse', async () => {
    const user = await app.createUser();
    const login = () => app.login(user);
    const first = await login();
    await Promise.all([
      app.post('/admin/auth/logout', { cookie: first.cookie }).expect(200),
      app.post('/admin/auth/logout', { cookie: first.cookie }).expect(200),
    ]);
    const second = await login();
    await app
      .post('/admin/auth/logout-all', { token: second.token })
      .expect(200);
    const third = await login();
    await app.post('/admin/auth/refresh', { cookie: third.cookie }).expect(200);
    await app.post('/admin/auth/refresh', { cookie: third.cookie }).expect(401);
    await app
      .post('/admin/auth/login', {
        body: { email: user.email, password: 'wrong-test-password' },
      })
      .expect(401);
    const final = await login();
    await app
      .post('/admin/auth/change-password', {
        token: final.token,
        body: {
          currentPassword: STRONG_PASSWORD,
          newPassword: 'Another-Test-Credential-26',
          confirmPassword: 'Another-Test-Credential-26',
        },
      })
      .expect(200);
    const { items } = await list({ group: 'security', targetId: user.id });
    expect(items.filter((event) => event.action === 'LOGOUT')).toHaveLength(1);
    expect(new Set(items.map((event) => event.action))).toEqual(
      new Set([
        'LOGIN_SUCCESS',
        'LOGIN_FAILURE',
        'LOGOUT',
        'LOGOUT_ALL',
        'PASSWORD_CHANGED',
        'REFRESH_REUSE_DETECTED',
      ]),
    );
    for (const event of items) {
      expect(event.target?.id).toBe(user.id);
      if (
        event.action === 'LOGIN_FAILURE' ||
        event.action === 'REFRESH_REUSE_DETECTED'
      )
        expect(event.actor).toBeNull();
      else expect(event.actor?.id).toBe(user.id);
      const text = JSON.stringify(await detail(event.id));
      expect(text).not.toContain(STRONG_PASSWORD);
      expect(text).not.toContain(final.token);
    }
  });
});
