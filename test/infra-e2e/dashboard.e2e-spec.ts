import { randomUUID } from 'node:crypto';
import { Role } from '../../src/database/entities/enums.js';
import { TestApp } from '../setup/app-harness.js';

describe('dashboard statistics (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let superAdmin: Awaited<ReturnType<TestApp['actor']>>;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  let food: string;
  let education: string;
  const unique = () => randomUUID().slice(0, 6);

  const overview = async () =>
    (await t.get('/admin/dashboard/overview', { token: admin.token })).body
      .data;
  const entry = async (
    word: string,
    senses: Array<Record<string, unknown>>,
  ) => {
    const response = await t.post('/admin/vocabulary', {
      token: admin.token,
      body: { word, senses },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.data as { id: string };
  };
  const sense = (over: Record<string, unknown> = {}) => ({
    partOfSpeech: 'NOUN',
    ipaUS: '/x/',
    meaningVi: `nghĩa ${unique()}`,
    examples: [{ exampleEn: 'A.', exampleVi: 'B.' }],
    ...over,
  });

  beforeAll(async () => {
    t = await TestApp.create({ categories: true });
    superAdmin = await t.actor({ role: Role.SUPER_ADMIN });
    admin = await t.actor({ role: Role.ADMIN });
    const rows: Array<{ id: string; slug: string }> = await t.source.query(
      'SELECT id, slug FROM vocabulary_categories',
    );
    food = rows.find((row) => row.slug === 'food-drink')!.id;
    education = rows.find((row) => row.slug === 'education')!.id;
  });
  afterAll(async () => {
    await t?.dispose();
  });

  it('starts at zero and never counts the seeded administrators as learners', async () => {
    expect(await overview()).toEqual({
      totalUsers: 0,
      activeUsers: 0,
      inactiveUsers: 0,
      totalVocabularyEntries: 0,
      activeVocabularyEntries: 0,
      totalVocabularySenses: 0,
      unassignedCefrSenses: 0,
      archivedVocabularyEntries: 0,
    });
  });

  it('is available to SUPER_ADMIN and ADMIN and rejects anonymous callers', async () => {
    for (const token of [superAdmin.token, admin.token])
      for (const path of [
        'overview',
        'cefr-distribution',
        'category-distribution',
        'recent-users',
        'recent-vocabulary',
      ]) {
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

  describe('vocabulary figures stay consistent with writes', () => {
    let book: { id: string };
    let apple: { id: string };
    beforeAll(async () => {
      apple = await entry(`apple-${unique()}`, [
        sense({ cefrLevel: 'A1', categoryIds: [food] }),
      ]);
      book = await entry(`book-${unique()}`, [
        sense({ cefrLevel: 'A1', categoryIds: [education] }),
        sense({
          partOfSpeech: 'VERB',
          cefrLevel: 'A2',
          categoryIds: [education],
        }),
        sense({ partOfSpeech: 'ADJECTIVE', cefrLevel: null }),
      ]);
    });

    it('reports entry, sense and unassigned-CEFR totals', async () => {
      expect(await overview()).toMatchObject({
        totalVocabularyEntries: 2,
        activeVocabularyEntries: 2,
        totalVocabularySenses: 4,
        unassignedCefrSenses: 1,
        archivedVocabularyEntries: 0,
      });
    });

    it('returns a zero-filled CEFR distribution including UNASSIGNED', async () => {
      const response = await t.get('/admin/dashboard/cefr-distribution', {
        token: admin.token,
      });
      const items: Array<{ level: string; count: number }> =
        response.body.data.items;
      expect(items.map((item) => item.level)).toEqual([
        'PRE_A1',
        'A1',
        'A2',
        'B1',
        'B2',
        'C1',
        'C2',
        'UNASSIGNED',
      ]);
      expect(
        Object.fromEntries(items.map((item) => [item.level, item.count])),
      ).toEqual({
        PRE_A1: 0,
        A1: 2,
        A2: 1,
        B1: 0,
        B2: 0,
        C1: 0,
        C2: 0,
        UNASSIGNED: 1,
      });
      expect(response.body.data.total).toBe(4);
    });

    it('distributes by category with distinct entry counts and meaningful ordering', async () => {
      const response = await t.get('/admin/dashboard/category-distribution', {
        token: admin.token,
        query: { limit: 3 },
      });
      expect(response.body.data).toHaveLength(3);
      expect(response.body.data[0]).toMatchObject({
        categoryName: 'Education',
        slug: 'education',
        senseCount: 2,
        entryCount: 1,
      });
      expect(response.body.data[1]).toMatchObject({
        categoryName: 'Food & Drink',
        senseCount: 1,
        entryCount: 1,
      });
      expect(response.body.data[2].senseCount).toBe(0);
      const all = await t.get('/admin/dashboard/category-distribution', {
        token: admin.token,
        query: { limit: 50 },
      });
      expect(all.body.data).toHaveLength(12);
      expect(Object.keys(all.body.data[0]).sort()).toEqual([
        'categoryId',
        'categoryName',
        'entryCount',
        'senseCount',
        'slug',
      ]);
    });

    it('lists recent vocabulary with sense counts and CEFR levels', async () => {
      const response = await t.get('/admin/dashboard/recent-vocabulary', {
        token: admin.token,
        query: { limit: 5 },
      });
      expect(response.body.data.map((row: { id: string }) => row.id)).toEqual([
        book.id,
        apple.id,
      ]);
      expect(response.body.data[0]).toMatchObject({
        sensesCount: 3,
        status: 'ACTIVE',
      });
      expect(response.body.data[0].cefrLevels.sort()).toEqual(
        ['A1', 'A2', null].sort((a, b) => String(a).localeCompare(String(b))),
      );
      expect(Object.keys(response.body.data[0]).sort()).toEqual([
        'cefrLevels',
        'id',
        'sensesCount',
        'status',
        'updatedAt',
        'word',
      ]);
    });

    it('reacts to archive, restore and sense removal (spec §39.7 #41)', async () => {
      await t.delete(`/admin/vocabulary/${apple.id}`, { token: admin.token });
      expect(await overview()).toMatchObject({
        totalVocabularyEntries: 1,
        totalVocabularySenses: 3,
        archivedVocabularyEntries: 1,
      });
      const cefr = await t.get('/admin/dashboard/cefr-distribution', {
        token: admin.token,
      });
      expect(
        cefr.body.data.items.find(
          (item: { level: string }) => item.level === 'A1',
        ).count,
      ).toBe(1);
      const food = await t.get('/admin/dashboard/category-distribution', {
        token: admin.token,
        query: { limit: 50 },
      });
      expect(
        food.body.data.find(
          (row: { slug: string }) => row.slug === 'food-drink',
        ),
      ).toMatchObject({ senseCount: 0, entryCount: 0 });
      const recent = await t.get('/admin/dashboard/recent-vocabulary', {
        token: admin.token,
      });
      expect(recent.body.data.map((row: { id: string }) => row.id)).toEqual([
        book.id,
      ]);
      await t.post(`/admin/vocabulary/${apple.id}/restore`, {
        token: admin.token,
        body: {},
      });
      expect(await overview()).toMatchObject({
        totalVocabularyEntries: 2,
        totalVocabularySenses: 4,
        archivedVocabularyEntries: 0,
      });
      await t.patch(`/admin/vocabulary/${apple.id}/status`, {
        token: admin.token,
        body: { status: 'INACTIVE' },
      });
      expect(await overview()).toMatchObject({
        totalVocabularyEntries: 2,
        activeVocabularyEntries: 1,
      });
    });
  });
});
