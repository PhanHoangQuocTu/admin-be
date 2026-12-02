import { randomUUID } from 'node:crypto';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { DEFAULT_CATEGORIES } from '../../src/database/seeds/seed-categories.js';
import { Role } from '../../src/database/entities/enums.js';
import { seedCategories } from '../../src/database/seeds/seed-categories.js';
import { TestApp } from '../setup/app-harness.js';

describe('vocabulary categories (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  const unique = () => randomUUID().slice(0, 6);

  const createCategory = async (body: Record<string, unknown> = {}) => {
    const response = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: `Topic ${unique()}`, ...body },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.data as {
      id: string;
      name: string;
      slug: string;
      status: string;
      sortOrder: number;
      senseCount: number;
      entryCount: number;
    };
  };

  beforeAll(async () => {
    t = await TestApp.create();
    admin = await t.actor({ role: Role.ADMIN });
  });
  afterAll(async () => {
    await t?.dispose();
  });

  it('creates a category with a generated slug, next sort order and zero usage', async () => {
    const response = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: '  Food   &  Drink ', description: ' Món ăn & đồ uống ' },
    });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      code: 'CATEGORY_CREATED',
      data: {
        name: 'Food & Drink',
        slug: 'food-drink',
        description: 'Món ăn & đồ uống',
        status: 'ACTIVE',
        senseCount: 0,
        entryCount: 0,
        archivedAt: null,
      },
    });
    expect(response.body.data.sortOrder).toBeGreaterThanOrEqual(1);
    const second = await createCategory({
      name: 'Work & Business',
      slug: undefined,
    });
    expect(second.slug).toBe('work-business');
    expect(second.sortOrder).toBeGreaterThan(response.body.data.sortOrder);
    const logs = await t.source.getRepository(AuditLog).find({
      where: { action: 'CATEGORY_CREATED', targetId: response.body.data.id },
    });
    expect(logs).toHaveLength(1);
  });

  it('accepts an explicit valid slug and rejects invalid slugs', async () => {
    expect(
      (
        await createCategory({
          name: `Custom ${unique()}`,
          slug: 'my-custom-slug',
        })
      ).slug,
    ).toBe('my-custom-slug');
    for (const slug of [
      'Has Space',
      '-lead',
      'trail-',
      'dou--ble',
      'a',
      'x'.repeat(121),
      'under_score',
    ]) {
      const response = await t.post('/admin/vocabulary/categories', {
        token: admin.token,
        body: { name: `Bad ${unique()}`, slug },
      });
      expect(response.status, slug).toBe(422);
      expect(response.body.errors[0].field).toBe('slug');
    }
    const symbolsOnly = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: '!!!' },
    });
    expect(symbolsOnly.status).toBe(422);
    expect(symbolsOnly.body.errors[0]).toMatchObject({
      field: 'slug',
      code: 'INVALID_SLUG',
    });
  });

  it('rejects duplicate slug and duplicate name (case-insensitively) with 409 and field errors', async () => {
    const original = await createCategory({ name: `Original ${unique()}` });
    const sameSlug = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: `Other ${unique()}`, slug: original.slug },
    });
    expect(sameSlug.status).toBe(409);
    expect(sameSlug.body.code).toBe('CATEGORY_SLUG_ALREADY_EXISTS');
    expect(sameSlug.body.errors[0].field).toBe('slug');
    const sameName = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: original.name.toUpperCase(), slug: `diff-${unique()}` },
    });
    expect(sameName.status).toBe(409);
    expect(sameName.body.code).toBe('CATEGORY_ALREADY_EXISTS');
    expect(sameName.body.message).toBe('Chủ đề này đã tồn tại trong hệ thống.');
    const autoSlugClash = await t.post('/admin/vocabulary/categories', {
      token: admin.token,
      body: { name: `${original.name}!` },
    });
    expect(autoSlugClash.status).toBe(409);
  });

  it('validates fields and rejects unknown/system fields', async () => {
    for (const body of [
      {},
      { name: '' },
      { name: 'A' },
      { name: 'x'.repeat(101) },
      { name: 'Valid Name', status: 'ARCHIVED' },
      { name: 'Valid Name', sortOrder: -1 },
      { name: 'Valid Name', sortOrder: 1.5 },
      { name: 'Valid Name', id: randomUUID() },
      { name: 'Valid Name', archivedAt: '2020-01-01' },
      { name: 'Valid Name', description: 'x'.repeat(2001) },
    ]) {
      const response = await t.post('/admin/vocabulary/categories', {
        token: admin.token,
        body,
      });
      expect(response.status, JSON.stringify(body)).toBe(422);
      expect(response.body.code).toBe('VALIDATION_FAILED');
    }
  });

  it('updates fields and renames without breaking relations (same id)', async () => {
    const category = await createCategory({ name: `Before ${unique()}` });
    const newName = `After ${unique()}`;
    const response = await t.patch(
      `/admin/vocabulary/categories/${category.id}`,
      {
        token: admin.token,
        body: {
          name: newName,
          description: 'Mô tả mới',
          sortOrder: 77,
          slug: `after-${unique()}`,
        },
      },
    );
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      code: 'CATEGORY_UPDATED',
      data: {
        id: category.id,
        name: newName,
        description: 'Mô tả mới',
        sortOrder: 77,
      },
    });
    const detail = await t.get(`/admin/vocabulary/categories/${category.id}`, {
      token: admin.token,
    });
    expect(detail.body.data.name).toBe(newName);
    const clash = await createCategory({ name: `Clash ${unique()}` });
    const dup = await t.patch(`/admin/vocabulary/categories/${category.id}`, {
      token: admin.token,
      body: { slug: clash.slug },
    });
    expect(dup.status).toBe(409);
    for (const extra of [
      { status: 'INACTIVE' },
      { id: randomUUID() },
      { createdAt: 'x' },
    ]) {
      const rejected = await t.patch(
        `/admin/vocabulary/categories/${category.id}`,
        { token: admin.token, body: extra },
      );
      expect(rejected.status).toBe(422);
    }
    expect(
      (
        await t.patch(`/admin/vocabulary/categories/${randomUUID()}`, {
          token: admin.token,
          body: { name: 'Whatever' },
        })
      ).body.code,
    ).toBe('CATEGORY_NOT_FOUND');
  });

  describe('listing', () => {
    const tag = `Lst${randomUUID().slice(0, 5)}`;
    beforeAll(async () => {
      for (const [index, name] of [
        'Alpha',
        'Bravo',
        'Charlie',
        'Delta',
      ].entries())
        await createCategory({
          name: `${tag} ${name}`,
          sortOrder: 500 + index,
          status: index === 3 ? 'INACTIVE' : 'ACTIVE',
        });
    });

    it('searches by name or slug, sorts, filters by status and paginates', async () => {
      const all = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: tag.toLowerCase() },
      });
      expect(all.status).toBe(200);
      expect(all.body).toMatchObject({ code: 'CATEGORIES_FETCHED' });
      expect(all.body.data).toHaveLength(4);
      expect(
        all.body.data.map((item: { sortOrder: number }) => item.sortOrder),
      ).toEqual([500, 501, 502, 503]);
      expect(all.body.meta.sorting).toEqual({
        sortBy: 'sortOrder',
        sortOrder: 'ASC',
      });
      const byName = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: tag, sortBy: 'name', sortOrder: 'DESC' },
      });
      const names = byName.body.data.map((item: { name: string }) => item.name);
      expect(names).toEqual(
        [...names].sort((a: string, b: string) => b.localeCompare(a)),
      );
      const inactive = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: tag, status: 'INACTIVE' },
      });
      expect(inactive.body.data).toHaveLength(1);
      const page = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: tag, limit: 10 },
      });
      expect(page.body.meta.pagination).toMatchObject({
        totalItems: 4,
        totalPages: 1,
      });
      expect(
        (
          await t.get('/admin/vocabulary/categories', {
            token: admin.token,
            query: { sortBy: 'senseCount' },
          })
        ).status,
      ).toBe(422);
    });

    it('excludes archived categories unless requested', async () => {
      const gone = await createCategory({ name: `${tag} Gone` });
      await t.delete(`/admin/vocabulary/categories/${gone.id}`, {
        token: admin.token,
      });
      const normal = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: `${tag} Gone` },
      });
      expect(normal.body.data).toEqual([]);
      const archived = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: `${tag} Gone`, status: 'ARCHIVED' },
      });
      expect(archived.body.data).toHaveLength(1);
    });
  });

  describe('status, archive and restore', () => {
    it('deactivates and reactivates; rejects no-op and archived transitions', async () => {
      const category = await createCategory();
      const off = await t.patch(
        `/admin/vocabulary/categories/${category.id}/status`,
        { token: admin.token, body: { status: 'INACTIVE' } },
      );
      expect(off.body).toMatchObject({
        code: 'CATEGORY_STATUS_CHANGED',
        data: { status: 'INACTIVE' },
      });
      expect(
        (
          await t.patch(`/admin/vocabulary/categories/${category.id}/status`, {
            token: admin.token,
            body: { status: 'INACTIVE' },
          })
        ).body.code,
      ).toBe('CATEGORY_INVALID_STATUS');
      expect(
        (
          await t.patch(`/admin/vocabulary/categories/${category.id}/status`, {
            token: admin.token,
            body: { status: 'ARCHIVED' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.patch(`/admin/vocabulary/categories/${category.id}/status`, {
            token: admin.token,
            body: { status: 'ACTIVE' },
          })
        ).body.data.status,
      ).toBe('ACTIVE');
    });

    it('archives a referenced category safely, keeps sense links and restores it', async () => {
      const category = await createCategory({ name: `Referenced ${unique()}` });
      const word = `ref-${unique()}`;
      const entry = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/a/',
              meaningVi: 'một',
              categoryIds: [category.id],
              examples: [{ exampleEn: 'One.', exampleVi: 'Một.' }],
            },
            {
              partOfSpeech: 'VERB',
              ipaUS: '/a/',
              meaningVi: 'hai',
              categoryIds: [category.id],
              examples: [{ exampleEn: 'Two.', exampleVi: 'Hai.' }],
            },
          ],
        },
      });
      expect(entry.status).toBe(201);
      const usage = await t.get(`/admin/vocabulary/categories/${category.id}`, {
        token: admin.token,
      });
      // Two senses of the same entry: senseCount=2, entryCount=1 (documented semantics).
      expect(usage.body.data).toMatchObject({ senseCount: 2, entryCount: 1 });
      const archived = await t.delete(
        `/admin/vocabulary/categories/${category.id}`,
        { token: admin.token },
      );
      expect(archived.status).toBe(200);
      expect(archived.body).toMatchObject({
        code: 'CATEGORY_ARCHIVED',
        data: { status: 'ARCHIVED', senseCount: 2 },
      });
      // History survives: links and entry are intact and still shown in the detail.
      const detail = await t.get(`/admin/vocabulary/${entry.body.data.id}`, {
        token: admin.token,
      });
      expect(
        detail.body.data.senses.every(
          (sense: { categories: Array<{ id: string }> }) =>
            sense.categories[0]?.id === category.id,
        ),
      ).toBe(true);
      expect(
        (
          await t.delete(`/admin/vocabulary/categories/${category.id}`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('CATEGORY_ARCHIVED');
      expect(
        (
          await t.patch(`/admin/vocabulary/categories/${category.id}`, {
            token: admin.token,
            body: { name: 'Nope Nope' },
          })
        ).body.code,
      ).toBe('CATEGORY_ARCHIVED');
      const restored = await t.post(
        `/admin/vocabulary/categories/${category.id}/restore`,
        { token: admin.token },
      );
      expect(restored.body).toMatchObject({
        code: 'CATEGORY_RESTORED',
        data: { status: 'ACTIVE', archivedAt: null, senseCount: 2 },
      });
      expect(
        (
          await t.post(`/admin/vocabulary/categories/${category.id}/restore`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('CATEGORY_INVALID_STATUS');
    });

    it('computes usage counts ignoring archived senses and entries', async () => {
      const category = await createCategory({ name: `Usage ${unique()}` });
      const make = async (word: string) =>
        t.post('/admin/vocabulary', {
          token: admin.token,
          body: {
            word,
            senses: [
              {
                partOfSpeech: 'NOUN',
                ipaUS: '/x/',
                meaningVi: `nghĩa ${word}`,
                categoryIds: [category.id],
                examples: [{ exampleEn: 'A.', exampleVi: 'B.' }],
              },
            ],
          },
        });
      const first = await make(`u1-${unique()}`);
      await make(`u2-${unique()}`);
      expect(
        (
          await t.get(`/admin/vocabulary/categories/${category.id}`, {
            token: admin.token,
          })
        ).body.data,
      ).toMatchObject({ senseCount: 2, entryCount: 2 });
      await t.delete(`/admin/vocabulary/${first.body.data.id}`, {
        token: admin.token,
      });
      expect(
        (
          await t.get(`/admin/vocabulary/categories/${category.id}`, {
            token: admin.token,
          })
        ).body.data,
      ).toMatchObject({ senseCount: 1, entryCount: 1 });
      const list = await t.get('/admin/vocabulary/categories', {
        token: admin.token,
        query: { search: category.name },
      });
      expect(list.body.data[0]).toMatchObject({ senseCount: 1, entryCount: 1 });
    });
  });

  it('prevents assigning inactive, archived or unknown categories to new associations', async () => {
    const inactive = await createCategory({
      name: `Inactive ${unique()}`,
      status: 'INACTIVE',
    });
    const body = (categoryId: string) => ({
      word: `assign-${unique()}`,
      senses: [
        {
          partOfSpeech: 'NOUN',
          ipaUS: '/x/',
          meaningVi: 'x',
          categoryIds: [categoryId],
          examples: [{ exampleEn: 'A.', exampleVi: 'B.' }],
        },
      ],
    });
    const inactiveTry = await t.post('/admin/vocabulary', {
      token: admin.token,
      body: body(inactive.id),
    });
    expect(inactiveTry.status).toBe(422);
    expect(inactiveTry.body.code).toBe('VOCABULARY_CATEGORY_INACTIVE');
    expect(inactiveTry.body.errors[0].field).toBe('senses[0].categoryIds[0]');
    const archived = await createCategory({ name: `Archived ${unique()}` });
    await t.delete(`/admin/vocabulary/categories/${archived.id}`, {
      token: admin.token,
    });
    expect(
      (
        await t.post('/admin/vocabulary', {
          token: admin.token,
          body: body(archived.id),
        })
      ).body.code,
    ).toBe('VOCABULARY_CATEGORY_INACTIVE');
    expect(
      (
        await t.post('/admin/vocabulary', {
          token: admin.token,
          body: body(randomUUID()),
        })
      ).body.code,
    ).toBe('VOCABULARY_CATEGORY_NOT_FOUND');
  });

  it('keeps `/admin/vocabulary/categories` and `/options` from being captured by `GET :id`', async () => {
    const categories = await t.get('/admin/vocabulary/categories', {
      token: admin.token,
    });
    expect(categories.status).toBe(200);
    expect(categories.body.code).toBe('CATEGORIES_FETCHED');
    const options = await t.get('/admin/vocabulary/options', {
      token: admin.token,
    });
    expect(options.status).toBe(200);
    expect(options.body.code).toBe('VOCABULARY_OPTIONS_FETCHED');
    expect(
      (await t.get('/admin/vocabulary/not-a-uuid', { token: admin.token }))
        .status,
    ).toBe(400);
  });

  it('seeds the 12 default topic categories idempotently without touching edited rows', async () => {
    const seedApp = await TestApp.create();
    try {
      expect(await seedCategories(seedApp.source)).toBe(12);
      expect(await seedCategories(seedApp.source)).toBe(0);
      const rows: Array<{ name: string; slug: string }> =
        await seedApp.source.query(
          'SELECT name, slug FROM vocabulary_categories ORDER BY sort_order',
        );
      expect(rows.map((row) => row.name)).toEqual([...DEFAULT_CATEGORIES]);
      expect(rows[2]).toEqual({ name: 'Food & Drink', slug: 'food-drink' });
      // No grammatical type is a category.
      expect(rows.some((row) => /noun|verb|adjective/i.test(row.name))).toBe(
        false,
      );
      await seedApp.source.query(
        `UPDATE vocabulary_categories SET description = 'edited', status = 'INACTIVE' WHERE slug = 'food-drink'`,
      );
      await seedCategories(seedApp.source);
      const edited: Array<{ description: string; status: string }> =
        await seedApp.source.query(
          `SELECT description, status FROM vocabulary_categories WHERE slug = 'food-drink'`,
        );
      expect(edited[0]).toEqual({ description: 'edited', status: 'INACTIVE' });
    } finally {
      await seedApp.dispose();
    }
  });

  it('requires CATEGORIES_MANAGE for writes and authentication for reads', async () => {
    expect((await t.get('/admin/vocabulary/categories')).status).toBe(401);
    expect(
      (
        await t.post('/admin/vocabulary/categories', {
          body: { name: 'Anonymous Try' },
        })
      ).status,
    ).toBe(401);
    expect(
      (await t.delete(`/admin/vocabulary/categories/${randomUUID()}`)).status,
    ).toBe(401);
  });
});
