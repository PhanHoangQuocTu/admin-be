import { randomUUID } from 'node:crypto';
import { Role } from '../../src/database/entities/enums.js';
import { TestApp } from '../setup/app-harness.js';

describe('dashboard statistics (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let superAdmin: Awaited<ReturnType<TestApp['actor']>>;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  const unique = () => randomUUID().slice(0, 6);

  const overview = async () =>
    (await t.get('/admin/dashboard/overview', { token: admin.token })).body
      .data;
  beforeAll(async () => {
    t = await TestApp.create();
    superAdmin = await t.actor({ role: Role.SUPER_ADMIN });
    admin = await t.actor({ role: Role.ADMIN });
  });
  afterAll(async () => {
    await t?.dispose();
  });

  it('starts at zero and never counts the seeded administrators as learners', async () => {
    expect(await overview()).toEqual({
      totalUsers: 0,
      activeUsers: 0,
      inactiveUsers: 0,
    });
  });

  it('is available to SUPER_ADMIN and ADMIN and rejects anonymous callers', async () => {
    for (const token of [superAdmin.token, admin.token])
      for (const path of ['overview', 'recent-users']) {
        const response = await t.get(`/admin/dashboard/${path}`, { token });
        expect(response.status, path).toBe(200);
        expect(response.body.success).toBe(true);
      }
    expect((await t.get('/admin/dashboard/overview')).status).toBe(401);
  });

  it('counts learners (excluding archived and administrators) and updates with user changes', async () => {
    const created: string[] = [];
    for (const status of ['ACTIVE', 'ACTIVE', 'INACTIVE']) {
      const response = await t.post('/admin/users', {
        token: admin.token,
        body: {
          fullName: `Learner ${unique()}`,
          email: `dash-${unique()}@example.test`,
          status,
        },
      });
      created.push(response.body.data.id);
    }
    expect(await overview()).toMatchObject({
      totalUsers: 3,
      activeUsers: 2,
      inactiveUsers: 1,
    });
    await t.delete(`/admin/users/${created[0]}`, { token: admin.token });
    expect(await overview()).toMatchObject({
      totalUsers: 2,
      activeUsers: 1,
      inactiveUsers: 1,
    });
    await t.patch(`/admin/users/${created[1]}/status`, {
      token: admin.token,
      body: { status: 'INACTIVE' },
    });
    expect(await overview()).toMatchObject({
      totalUsers: 2,
      activeUsers: 0,
      inactiveUsers: 2,
    });
  });

  it('lists recent learners newest first, limited and without administrators', async () => {
    const response = await t.get('/admin/dashboard/recent-users', {
      token: admin.token,
      query: { limit: 2 },
    });
    expect(response.body.data).toHaveLength(2);
    expect(Object.keys(response.body.data[0]).sort()).toEqual([
      'createdAt',
      'email',
      'fullName',
      'id',
      'status',
    ]);
    const times = response.body.data.map((user: { createdAt: string }) =>
      Date.parse(user.createdAt),
    );
    expect(times[0]).toBeGreaterThanOrEqual(times[1]);
    expect(
      response.body.data.every(
        (user: { email: string }) =>
          !user.email.startsWith('admin-') &&
          !user.email.startsWith('super_admin-'),
      ),
    ).toBe(true);
    expect(
      (
        await t.get('/admin/dashboard/recent-users', {
          token: admin.token,
          query: { limit: 0 },
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await t.get('/admin/dashboard/recent-users', {
          token: admin.token,
          query: { limit: 51 },
        })
      ).status,
    ).toBe(422);
  });
});
