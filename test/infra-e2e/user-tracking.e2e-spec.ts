import { randomUUID } from 'node:crypto';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { Role } from '../../src/database/entities/enums.js';
import { AuditAction } from '../../src/modules/audit/audit.service.js';
import { TestApp } from '../setup/app-harness.js';

describe('user tracking (real PostgreSQL)', () => {
  const path = '/admin/dashboard/user-tracking';
  let app: TestApp;
  let admin: Awaited<ReturnType<TestApp['actor']>>;

  beforeAll(async () => {
    app = await TestApp.create();
    admin = await app.actor({ role: Role.SUPER_ADMIN });
  });

  afterAll(async () => {
    await app?.dispose();
  });

  it('requires authentication and accepts only the supported window lengths', async () => {
    expect((await app.get(path)).status).toBe(401);
    expect(
      (await app.get(`${path}?windowMinutes=45`, { token: admin.token }))
        .status,
    ).toBe(422);

    const response = await app.get(path, { token: admin.token });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      timeZone: 'Asia/Bangkok',
      windowMinutes: 30,
      login: { uniqueUsers: 0, recent: [] },
    });
    expect(response.body.data.login.buckets).toHaveLength(6);
    expect(response.body.data.newUsers).toHaveLength(7);
    expect(
      response.body.data.newUsers.map(
        (point: { count: number }) => point.count,
      ),
    ).toEqual(Array(7).fill(0));
    const event = await app.source.getRepository(AuditLog).findOneBy({
      action: AuditAction.LOGIN_SUCCESS,
      actorId: admin.id,
    });
    expect(event).toMatchObject({ metadata: { actorRole: Role.SUPER_ADMIN } });
  });

  it('counts distinct users per window and bucket, and shows only successful user sign-ins', async () => {
    const first = await app.createUser({ role: Role.LEARNER, password: null });
    const second = await app.createUser({ role: Role.LEARNER, password: null });
    const events = [
      { actorId: first.id, actorRole: Role.LEARNER, minutes: 2 },
      { actorId: first.id, actorRole: Role.LEARNER, minutes: 3 },
      { actorId: first.id, actorRole: Role.LEARNER, minutes: 12 },
      { actorId: second.id, actorRole: Role.LEARNER, minutes: 40 },
      { actorId: admin.id, actorRole: Role.SUPER_ADMIN, minutes: 2 },
      {
        actorId: second.id,
        actorRole: Role.LEARNER,
        minutes: 1,
        action: AuditAction.LOGIN_FAILURE,
      },
    ];
    await app.source.getRepository(AuditLog).insert(
      events.map((event) => ({
        id: randomUUID(),
        actorId: event.actorId,
        action: event.action ?? AuditAction.LOGIN_SUCCESS,
        targetType: 'USER',
        targetId: event.actorId,
        metadata: { actorRole: event.actorRole },
        createdAt: new Date(Date.now() - event.minutes * 60_000),
      })),
    );

    const last30 = await app.get(`${path}?windowMinutes=30`, {
      token: admin.token,
    });
    const last60 = await app.get(`${path}?windowMinutes=60`, {
      token: admin.token,
    });
    expect(last30.status).toBe(200);
    expect(last60.status).toBe(200);
    expect(last30.body.data.login.uniqueUsers).toBe(1);
    expect(
      last30.body.data.login.buckets.map(
        (point: { count: number }) => point.count,
      ),
    ).toEqual([0, 0, 0, 1, 0, 1]);
    expect(last60.body.data.login.uniqueUsers).toBe(2);
    expect(last60.body.data.login.buckets).toHaveLength(12);
    expect(
      last60.body.data.login.recent.map(
        (event: { userId: string }) => event.userId,
      ),
    ).toEqual([first.id, first.id, first.id, second.id]);
    expect(last60.body.data.login.recent[0]).not.toHaveProperty('ipAddress');
  });

  it('keeps a creation in its local calendar day after the user is promoted', async () => {
    const created = await app.post('/admin/users', {
      token: admin.token,
      body: { fullName: 'Test User', email: 'tracking-promotion@example.test' },
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    const promotion = await app.patch(`/admin/users/${id}/role`, {
      token: admin.token,
      body: { role: Role.ADMIN, initialPassword: 'Unique-Long-Phrase42!' },
    });
    expect(promotion.status).toBe(200);
    const [day] = await app.source.query<Array<{ day: string }>>(
      `WITH updated AS (
         UPDATE users
            SET created_at = ((statement_timestamp() AT TIME ZONE 'Asia/Bangkok')::date - 2)::timestamp
                              AT TIME ZONE 'Asia/Bangkok'
          WHERE id = $1 RETURNING created_at
       )
       SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day FROM updated`,
      [id],
    );

    const response = await app.get(path, { token: admin.token });
    expect(response.status).toBe(200);
    expect(response.body.data.newUsers).toContainEqual({
      date: day?.day,
      count: 1,
    });
  });
});
