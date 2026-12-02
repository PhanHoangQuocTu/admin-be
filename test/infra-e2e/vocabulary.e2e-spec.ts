import { randomBytes, randomUUID } from 'node:crypto';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { Role } from '../../src/database/entities/enums.js';
import { TestApp } from '../setup/app-harness.js';

interface Example {
  id?: string;
  exampleEn: string;
  exampleVi: string;
}
interface SenseBody {
  id?: string;
  partOfSpeech: string;
  ipaUS: string;
  ipaUK?: string | null;
  meaningVi: string;
  cefrLevel?: string | null;
  categoryIds?: string[];
  usageNote?: string | null;
  examples: Example[];
  removedExampleIds?: string[];
}

describe('vocabulary entries, senses and examples (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  let education: string;
  let travel: string;
  let food: string;
  const unique = () => randomUUID().slice(0, 6);

  const noun = (over: Partial<SenseBody> = {}): SenseBody => ({
    partOfSpeech: 'NOUN',
    ipaUS: '/bʊk/',
    ipaUK: '/bʊk/',
    meaningVi: 'Quyển sách',
    cefrLevel: 'A1',
    categoryIds: [],
    examples: [
      {
        exampleEn: 'I read a book every day.',
        exampleVi: 'Tôi đọc một quyển sách mỗi ngày.',
      },
    ],
    ...over,
  });
  const verb = (over: Partial<SenseBody> = {}): SenseBody => ({
    partOfSpeech: 'VERB',
    ipaUS: '/bʊk/',
    meaningVi: 'Đặt chỗ, đặt trước',
    cefrLevel: 'A2',
    categoryIds: [],
    examples: [
      {
        exampleEn: 'I booked a hotel yesterday.',
        exampleVi: 'Tôi đã đặt khách sạn hôm qua.',
      },
    ],
    ...over,
  });
  const create = (body: unknown, token = admin.token) =>
    t.post('/admin/vocabulary', { token, body });
  const createOk = async (
    word: string,
    senses: SenseBody[] = [noun()],
    status?: string,
  ) => {
    const response = await create({
      word,
      senses,
      ...(status ? { status } : {}),
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.data as {
      id: string;
      word: string;
      version: number;
      status: string;
      senses: Array<{
        id: string;
        partOfSpeech: string;
        meaningVi: string;
        sortOrder: number;
        categories: Array<{ id: string }>;
        examples: Array<{ id: string; exampleEn: string; sortOrder: number }>;
      }>;
    };
  };
  const detail = async (id: string) =>
    (await t.get(`/admin/vocabulary/${id}`, { token: admin.token })).body.data;
  const counts = async () => {
    const [row]: Array<{ entries: string; senses: string; examples: string }> =
      await t.source.query(
        `SELECT (SELECT count(*) FROM vocabulary_entries) AS entries, (SELECT count(*) FROM vocabulary_senses) AS senses, (SELECT count(*) FROM vocabulary_examples) AS examples`,
      );
    return {
      entries: Number(row!.entries),
      senses: Number(row!.senses),
      examples: Number(row!.examples),
    };
  };

  beforeAll(async () => {
    t = await TestApp.create({ categories: true });
    admin = await t.actor({ role: Role.ADMIN });
    const rows: Array<{ id: string; slug: string }> = await t.source.query(
      'SELECT id, slug FROM vocabulary_categories',
    );
    const bySlug = (slug: string) => rows.find((row) => row.slug === slug)!.id;
    education = bySlug('education');
    travel = bySlug('travel-transportation');
    food = bySlug('food-drink');
  });
  afterAll(async () => {
    await t?.dispose();
  });

  describe('create', () => {
    it('creates one entry with one sense and returns the persisted aggregate with stable ids', async () => {
      const word = `apple-${unique()}`;
      const entry = await createOk(word, [
        noun({ ipaUS: '/ˈæp.əl/', meaningVi: 'Quả táo', categoryIds: [food] }),
      ]);
      expect(entry).toMatchObject({ word, status: 'ACTIVE', version: 1 });
      expect(entry.senses).toHaveLength(1);
      expect(entry.senses[0]).toMatchObject({
        partOfSpeech: 'NOUN',
        partOfSpeechLabel: 'Danh từ',
        ipaUS: '/ˈæp.əl/',
        meaningVi: 'Quả táo',
        cefrLevel: 'A1',
        usageNote: null,
      });
      expect(entry.senses[0]!.categories).toEqual([
        { id: food, name: 'Food & Drink', slug: 'food-drink' },
      ]);
      expect(entry.senses[0]!.examples).toHaveLength(1);
      expect(entry.senses[0]!.examples[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
      const response = await create({
        word: `${word}-2`,
        senses: [noun({ meaningVi: 'khác' })],
      });
      expect(response.body).toMatchObject({
        statusCode: 201,
        code: 'VOCABULARY_CREATED',
        message: 'Tạo từ vựng thành công.',
      });
    });

    it('creates one entry with two senses (different part of speech, own IPA, categories, CEFR)', async () => {
      const word = `book-${unique()}`;
      const entry = await createOk(word, [
        noun({ ipaUS: '/bʊk/', categoryIds: [education] }),
        verb({ ipaUS: '/bʊk/', ipaUK: null, categoryIds: [travel] }),
      ]);
      expect(entry.senses.map((sense) => sense.partOfSpeech)).toEqual([
        'NOUN',
        'VERB',
      ]);
      expect(entry.senses.map((sense) => sense.sortOrder)).toEqual([0, 1]);
      expect(entry.senses[0]!.categories[0]!.id).toBe(education);
      expect(entry.senses[1]!.categories[0]!.id).toBe(travel);
      expect(
        await t.source.query(
          'SELECT 1 FROM vocabulary_entries WHERE normalized_word = $1',
          [word],
        ),
      ).toHaveLength(1);
    });

    it('keeps different IPA per sense (record noun vs verb)', async () => {
      const word = `record-${unique()}`;
      const entry = await createOk(word, [
        noun({
          ipaUS: '/ˈrek.ərd/',
          ipaUK: '/ˈrek.ɔːd/',
          meaningVi: 'Hồ sơ, bản ghi',
        }),
        verb({ ipaUS: '/rɪˈkɔːrd/', ipaUK: '/rɪˈkɔːd/', meaningVi: 'Ghi lại' }),
      ]);
      const fetched = await detail(entry.id);
      expect(
        fetched.senses.map((sense: { ipaUS: string }) => sense.ipaUS),
      ).toEqual(['/ˈrek.ərd/', '/rɪˈkɔːrd/']);
      const list = await t.get('/admin/vocabulary', {
        token: admin.token,
        query: { search: word },
      });
      expect(list.body.data[0]).toMatchObject({
        hasMultiplePronunciations: true,
        primaryIPA: '/ˈrek.ərd/',
      });
    });

    it('creates one sense with multiple examples in order', async () => {
      const entry = await createOk(`travel-${unique()}`, [
        noun({
          examples: [
            { exampleEn: 'Example one.', exampleVi: 'Ví dụ một.' },
            { exampleEn: 'Example two.', exampleVi: 'Ví dụ hai.' },
            { exampleEn: 'Example three.', exampleVi: 'Ví dụ ba.' },
          ],
        }),
      ]);
      expect(
        entry.senses[0]!.examples.map((example) => example.exampleEn),
      ).toEqual(['Example one.', 'Example two.', 'Example three.']);
      expect(
        entry.senses[0]!.examples.map((example) => example.sortOrder),
      ).toEqual([0, 1, 2]);
    });

    it('supports phrasal verbs, hyphens, apostrophes and diacritics; stores cleaned display text', async () => {
      const entry = await createOk(`  take   care  of ${unique()}  `, [
        noun({
          meaningVi: '  Chăm   sóc  ',
          usageNote: '  Thường dùng với "of".  ',
        }),
      ]);
      expect(entry.word).toMatch(/^take care of [0-9a-f]{6}$/);
      expect(entry.senses[0]).toMatchObject({
        meaningVi: 'Chăm sóc',
        usageNote: 'Thường dùng với "of".',
      });
      expect((await createOk(`mother-in-law's-${unique()}`)).word).toContain(
        "mother-in-law's",
      );
    });

    describe('validation (nested field paths and Vietnamese messages)', () => {
      const expectError = async (
        body: unknown,
        field: string,
        code: string,
        message?: string,
      ) => {
        const response = await create(body);
        expect(response.status, JSON.stringify(response.body)).toBe(422);
        expect(response.body.code).toBe('VALIDATION_FAILED');
        expect(response.body.errors).toContainEqual(
          expect.objectContaining({
            field,
            code,
            ...(message ? { message } : {}),
          }),
        );
      };
      it('rejects an entry without a word', async () => {
        await expectError(
          { senses: [noun()] },
          'word',
          'REQUIRED_FIELD',
          'Từ tiếng Anh không được để trống.',
        );
        await expectError(
          { word: '   ', senses: [noun()] },
          'word',
          'REQUIRED_FIELD',
        );
      });
      it('rejects an entry without senses (missing, empty)', async () => {
        await expectError({ word: 'x-word' }, 'senses', 'REQUIRED_FIELD');
        await expectError(
          { word: 'x-word', senses: [] },
          'senses',
          'VOCABULARY_SENSE_REQUIRED',
          'Mỗi từ vựng phải có ít nhất một nghĩa.',
        );
      });
      it('rejects a sense without part of speech / with an unknown one', async () => {
        const { partOfSpeech: _omit, ...withoutPos } = noun();
        await expectError(
          { word: 'x-word', senses: [withoutPos] },
          'senses[0].partOfSpeech',
          'REQUIRED_FIELD',
        );
        await expectError(
          { word: 'x-word', senses: [noun({ partOfSpeech: 'NOUNN' })] },
          'senses[0].partOfSpeech',
          'INVALID_VALUE',
        );
        await expectError(
          { word: 'x-word', senses: [noun({ partOfSpeech: 'noun' })] },
          'senses[0].partOfSpeech',
          'INVALID_VALUE',
        );
      });
      it('rejects a sense without IPA US (but allows missing IPA UK)', async () => {
        await expectError(
          { word: 'x-word', senses: [noun({ ipaUS: '' })] },
          'senses[0].ipaUS',
          'REQUIRED_FIELD',
          'Phiên âm IPA (Mỹ) là trường bắt buộc.',
        );
        await expectError(
          { word: 'x-word', senses: [noun(), verb({ ipaUS: undefined })] },
          'senses[1].ipaUS',
          'REQUIRED_FIELD',
        );
        await expectError(
          { word: 'x-word', senses: [noun({ ipaUS: 'bad\u0007ipa' })] },
          'senses[0].ipaUS',
          'INVALID_CHARACTERS',
        );
        await expectError(
          { word: 'x-word', senses: [noun({ ipaUS: 'x'.repeat(256) })] },
          'senses[0].ipaUS',
          'VALUE_TOO_LONG',
        );
        const noUk = await create({
          word: `nouk-${unique()}`,
          senses: [noun({ ipaUK: undefined })],
        });
        expect(noUk.status).toBe(201);
      });
      it('rejects a sense without meaning', async () => {
        await expectError(
          { word: 'x-word', senses: [noun({ meaningVi: '' })] },
          'senses[0].meaningVi',
          'REQUIRED_FIELD',
          'Nghĩa tiếng Việt không được để trống.',
        );
      });
      it('rejects a sense without examples (missing and empty)', async () => {
        await expectError(
          { word: 'x-word', senses: [noun({ examples: [] })] },
          'senses[0].examples',
          'VOCABULARY_EXAMPLE_REQUIRED',
          'Mỗi nghĩa của từ vựng phải có ít nhất một câu ví dụ.',
        );
        const { examples: _omit, ...withoutExamples } = noun();
        await expectError(
          { word: 'x-word', senses: [withoutExamples] },
          'senses[0].examples',
          'REQUIRED_FIELD',
        );
      });
      it('rejects examples missing English text or Vietnamese translation', async () => {
        await expectError(
          {
            word: 'x-word',
            senses: [noun({ examples: [{ exampleEn: '', exampleVi: 'Có.' }] })],
          },
          'senses[0].examples[0].exampleEn',
          'REQUIRED_FIELD',
        );
        await expectError(
          {
            word: 'x-word',
            senses: [noun({ examples: [{ exampleEn: 'OK.', exampleVi: '' }] })],
          },
          'senses[0].examples[0].exampleVi',
          'REQUIRED_FIELD',
        );
        await expectError(
          {
            word: 'x-word',
            senses: [
              noun(),
              verb({
                examples: [
                  { exampleEn: 'OK.', exampleVi: 'OK.' },
                  { exampleEn: 'x' } as unknown as Example,
                ],
              }),
            ],
          },
          'senses[1].examples[1].exampleVi',
          'REQUIRED_FIELD',
        );
      });
      it('rejects invalid CEFR and accepts null / omitted as Unassigned', async () => {
        await expectError(
          { word: 'x-word', senses: [noun({ cefrLevel: 'B3' })] },
          'senses[0].cefrLevel',
          'INVALID_CEFR_LEVEL',
          'Trình độ CEFR không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.',
        );
        for (const level of ['A5', 'Advanced', 'a1', '']) {
          expect(
            (
              await create({
                word: 'x-word',
                senses: [noun({ cefrLevel: level })],
              })
            ).status,
            level,
          ).toBe(422);
        }
        const unassigned = await createOk(`unassigned-${unique()}`, [
          noun({ cefrLevel: null }),
          verb({ cefrLevel: undefined }),
        ]);
        expect(
          unassigned.senses.every(
            (sense) =>
              (sense as unknown as { cefrLevel: string | null }).cefrLevel ===
              null,
          ),
        ).toBe(true);
        for (const level of ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
          expect(
            (
              await create({
                word: `lvl-${level}-${unique()}`,
                senses: [noun({ cefrLevel: level })],
              })
            ).status,
          ).toBe(201);
      });
      it('rejects unknown payload fields and malformed category ids with precise paths', async () => {
        await expectError(
          { word: 'x-word', senses: [noun()], id: randomUUID() },
          'id',
          'UNKNOWN_FIELD',
        );
        await expectError(
          { word: 'x-word', senses: [{ ...noun(), extra: 1 }] },
          'senses[0].extra',
          'UNKNOWN_FIELD',
        );
        await expectError(
          {
            word: 'x-word',
            senses: [noun({ categoryIds: [education, 'nope'] })],
          },
          'senses[0].categoryIds[1]',
          'INVALID_UUID',
        );
        await expectError(
          { word: 'x-word', status: 'ARCHIVED', senses: [noun()] },
          'status',
          'INVALID_VALUE',
        );
      });
      it('left no orphan senses or incomplete aggregates behind', async () => {
        const orphans: unknown[] = await t.source.query(
          `SELECT 1 FROM vocabulary_senses s LEFT JOIN vocabulary_examples e ON e.sense_id = s.id WHERE e.id IS NULL`,
        );
        expect(orphans).toHaveLength(0);
        const empty: unknown[] = await t.source.query(
          `SELECT 1 FROM vocabulary_entries e LEFT JOIN vocabulary_senses s ON s.entry_id = e.id WHERE s.id IS NULL`,
        );
        expect(empty).toHaveLength(0);
      });
    });

    describe('business rules', () => {
      it('rejects duplicate entries case-insensitively and points to the existing word', async () => {
        const word = `Dupe${unique()}`;
        await createOk(word);
        for (const variant of [
          word.toLowerCase(),
          word.toUpperCase(),
          `  ${word}  `,
        ]) {
          const response = await create({ word: variant, senses: [noun()] });
          expect(response.status).toBe(409);
          expect(response.body.code).toBe('VOCABULARY_ALREADY_EXISTS');
          expect(response.body.errors[0]).toMatchObject({
            field: 'word',
            code: 'DUPLICATE_WORD',
          });
          expect(response.body.errors[0].message).toContain(
            'bổ sung nghĩa mới',
          );
        }
      });
      it('does not create a second entry for an archived word and recommends restoration', async () => {
        const word = `gone-${unique()}`;
        const entry = await createOk(word);
        await t.delete(`/admin/vocabulary/${entry.id}`, { token: admin.token });
        const response = await create({ word, senses: [noun()] });
        expect(response.status).toBe(409);
        expect(response.body.errors[0]).toMatchObject({
          code: 'ARCHIVED_DUPLICATE_WORD',
        });
        expect(response.body.errors[0].message).toContain('khôi phục');
      });
      it('rejects duplicate senses inside a payload (same POS + normalized meaning)', async () => {
        const response = await create({
          word: `dup-sense-${unique()}`,
          senses: [
            noun({ meaningVi: 'Quyển sách' }),
            noun({ meaningVi: '  quyển   SÁCH ' }),
          ],
        });
        expect(response.status).toBe(422);
        expect(response.body.code).toBe('VOCABULARY_SENSE_DUPLICATE');
        expect(response.body.errors[0].field).toBe('senses[1]');
      });
      it('allows the same part of speech with genuinely different meanings, and the same meaning with different POS', async () => {
        const entry = await createOk(`bank-${unique()}`, [
          noun({ meaningVi: 'Ngân hàng' }),
          noun({ meaningVi: 'Bờ sông' }),
          verb({ meaningVi: 'Ngân hàng' }),
        ]);
        expect(entry.senses).toHaveLength(3);
      });
      it('rejects duplicate examples inside a sense but allows the same sentence in another sense', async () => {
        const dupes = await create({
          word: `dup-ex-${unique()}`,
          senses: [
            noun({
              examples: [
                { exampleEn: 'Same sentence.', exampleVi: 'Câu giống.' },
                { exampleEn: '  same   SENTENCE.', exampleVi: 'câu  giống.' },
              ],
            }),
          ],
        });
        expect(dupes.status).toBe(422);
        expect(dupes.body.code).toBe('VOCABULARY_EXAMPLE_DUPLICATE');
        expect(dupes.body.errors[0].field).toBe('senses[0].examples[1]');
        const across = await create({
          word: `dup-ex2-${unique()}`,
          senses: [
            noun({ examples: [{ exampleEn: 'Same.', exampleVi: 'Giống.' }] }),
            verb({ examples: [{ exampleEn: 'Same.', exampleVi: 'Giống.' }] }),
          ],
        });
        expect(across.status).toBe(201);
      });
      it('keeps identical English with a different translation (needs human review, not auto-deleted)', async () => {
        const response = await create({
          word: `ambig-${unique()}`,
          senses: [
            noun({
              examples: [
                { exampleEn: 'It is fine.', exampleVi: 'Nó ổn.' },
                { exampleEn: 'It is fine.', exampleVi: 'Nó đẹp.' },
              ],
            }),
          ],
        });
        expect(response.status).toBe(201);
        expect(response.body.data.senses[0].examples).toHaveLength(2);
      });
      it('assigns multiple categories to one sense', async () => {
        const entry = await createOk(`multi-cat-${unique()}`, [
          noun({ categoryIds: [education, travel, food] }),
        ]);
        expect(
          entry.senses[0]!.categories.map((category) => category.id).sort(),
        ).toEqual([education, travel, food].sort());
        const duplicateIds = await create({
          word: `dupcat-${unique()}`,
          senses: [noun({ categoryIds: [education, education] })],
        });
        expect(duplicateIds.status).toBe(422);
      });
      it('rolls the whole aggregate back when a late step fails (no partial entries, senses or examples)', async () => {
        const before = await counts();
        const word = `rollback-${unique()}`;
        // Two concurrent creates of one word: one wins, the loser leaves nothing behind.
        const [first, second] = await Promise.all([
          create({ word, senses: [noun(), verb()] }),
          create({
            word,
            senses: [
              noun({ meaningVi: 'khác 1' }),
              verb({ meaningVi: 'khác 2' }),
              noun({ meaningVi: 'khác 3' }),
            ],
          }),
        ]);
        expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
          201, 409,
        ]);
        const after = await counts();
        const winner = first.status === 201 ? first : second;
        expect(after.entries - before.entries).toBe(1);
        expect(after.senses - before.senses).toBe(
          winner.body.data.senses.length,
        );
        expect(after.examples - before.examples).toBe(
          winner.body.data.senses.length,
        );
      });
      it('audits creation transactionally', async () => {
        const entry = await createOk(`audit-${unique()}`);
        const logs = await t.source.getRepository(AuditLog).find({
          where: { action: 'VOCABULARY_CREATED', targetId: entry.id },
        });
        expect(logs).toHaveLength(1);
        expect(logs[0]).toMatchObject({
          actorId: admin.id,
          targetType: 'VOCABULARY_ENTRY',
        });
        expect(logs[0]!.afterValue).toMatchObject({
          sensesCount: 1,
          examplesCount: 1,
        });
      });
    });
  });

  it('accepts maximum-length, non-repetitive Vietnamese text (index tuples stay within btree limits)', async () => {
    // Random (incompressible) text over a 3-byte-per-char alphabet: raw index tuples of a
    // btree on these columns would be ~4-9 KB, far above the 2704-byte limit, and pglz cannot
    // shrink them. md5-based identity indexes must accept it.
    const alphabet =
      'ạảãàáâăắằẳẵặđêếềểễệôốồổỗộơớờởỡợưứừửữựḀḂḄḆḈḊḌḎḐḒḔḖḘḚḜḞḠḢḤḦḨ';
    const randomText = (length: number) =>
      Array.from(
        randomBytes(length),
        (byte) => alphabet[byte % alphabet.length]!,
      ).join('');
    const longText = (_seed: string) => randomText(2000);
    const meaning = randomText(1000);
    const response = await create({
      word: `long-${unique()}`,
      senses: [
        {
          ...noun({ meaningVi: meaning }),
          examples: [
            { exampleEn: longText('en'), exampleVi: longText('vietnamese') },
          ],
        },
      ],
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
  });

  describe('read: list, search, filters, sort, pagination, details', () => {
    const tag = `rd${randomUUID().slice(0, 5)}`;
    let ids: Record<string, string>;
    beforeAll(async () => {
      const make = async (key: string, senses: SenseBody[], status?: string) =>
        (await createOk(`${tag}-${key}`, senses, status)).id;
      ids = {
        apple: await make('apple', [
          noun({ meaningVi: 'Quả táo', cefrLevel: 'A1', categoryIds: [food] }),
        ]),
        // NOUN@A1 + VERB@B2: must NOT match VERB + A1.
        book: await make('book', [
          noun({
            meaningVi: 'Quyển sách',
            cefrLevel: 'A1',
            categoryIds: [education],
          }),
          verb({
            meaningVi: 'Đặt chỗ',
            cefrLevel: 'B2',
            categoryIds: [travel],
          }),
        ]),
        negotiate: await make('negotiate', [
          verb({ meaningVi: 'Đàm phán', cefrLevel: 'C1', categoryIds: [] }),
        ]),
        beautiful: await make('beautiful', [
          {
            ...noun({ meaningVi: 'Đẹp', cefrLevel: null }),
            partOfSpeech: 'ADJECTIVE',
          },
        ]),
        quiet: await make(
          'quiet',
          [noun({ meaningVi: 'Yên tĩnh', cefrLevel: 'A2' })],
          'INACTIVE',
        ),
      };
    });
    const search = (query: Record<string, string | number>) =>
      t.get('/admin/vocabulary', {
        token: admin.token,
        query: { search: tag, ...query },
      });
    const words = (response: { body: { data: Array<{ word: string }> } }) =>
      response.body.data.map((row) => row.word.replace(`${tag}-`, '')).sort();

    it('returns summary rows with the §19.3 projection and the §13.3 meta', async () => {
      const response = await search({
        sortBy: 'word',
        sortOrder: 'ASC',
        limit: 10,
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        code: 'VOCABULARY_FETCHED',
        statusCode: 200,
      });
      expect(response.body.meta.pagination).toMatchObject({
        page: 1,
        limit: 10,
        totalItems: 5,
        totalPages: 1,
        hasNextPage: false,
      });
      expect(response.body.meta.sorting).toEqual({
        sortBy: 'word',
        sortOrder: 'ASC',
      });
      const book = response.body.data.find(
        (row: { word: string }) => row.word === `${tag}-book`,
      );
      expect(book).toMatchObject({
        id: ids.book,
        status: 'ACTIVE',
        sensesCount: 2,
        uniquePartsOfSpeech: ['NOUN', 'VERB'],
        cefrLevels: ['A1', 'B2'],
        primaryIPA: '/bʊk/',
        hasMultiplePronunciations: false,
        version: 1,
      });
      expect(
        book.categories
          .map((category: { slug: string }) => category.slug)
          .sort(),
      ).toEqual(['education', 'travel-transportation']);
      expect(book).not.toHaveProperty('senses');
      expect(book).not.toHaveProperty('examples');
    });

    it('searches by English word (case-insensitive) and by Vietnamese meaning', async () => {
      expect(
        words(
          await t.get('/admin/vocabulary', {
            token: admin.token,
            query: { search: `${tag}-APPLE` },
          }),
        ),
      ).toEqual(['apple']);
      expect(
        words(
          await t.get('/admin/vocabulary', {
            token: admin.token,
            query: { search: 'đàm phán' },
          }),
        ),
      ).toEqual(['negotiate']);
      expect(
        words(
          await t.get('/admin/vocabulary', {
            token: admin.token,
            query: { search: 'ĐÀM  PHÁN' },
          }),
        ),
      ).toEqual(['negotiate']);
      expect(
        (
          await t.get('/admin/vocabulary', {
            token: admin.token,
            query: { search: '%' },
          })
        ).body.data,
      ).toEqual([]);
      const injection = await t.get('/admin/vocabulary', {
        token: admin.token,
        query: { search: `'; DROP TABLE vocabulary_entries;--` },
      });
      expect(injection.status).toBe(200);
      expect(
        (await t.get('/admin/vocabulary', { token: admin.token })).status,
      ).toBe(200);
    });

    it('filters by part of speech (any active sense)', async () => {
      expect(words(await search({ partOfSpeech: 'VERB' }))).toEqual([
        'book',
        'negotiate',
      ]);
      expect(words(await search({ partOfSpeech: 'ADJECTIVE' }))).toEqual([
        'beautiful',
      ]);
      expect(words(await search({ partOfSpeech: 'VERB,ADJECTIVE' }))).toEqual([
        'beautiful',
        'book',
        'negotiate',
      ]);
      expect((await search({ partOfSpeech: 'NOUNN' })).status).toBe(422);
    });

    it('filters by category and CEFR (including UNASSIGNED)', async () => {
      expect(words(await search({ categoryIds: education }))).toEqual(['book']);
      expect(words(await search({ categoryIds: `${food},${travel}` }))).toEqual(
        ['apple', 'book'],
      );
      expect(words(await search({ cefrLevels: 'C1' }))).toEqual(['negotiate']);
      expect(words(await search({ cefrLevels: 'UNASSIGNED' }))).toEqual([
        'beautiful',
      ]);
      expect(words(await search({ cefrLevels: 'A1,UNASSIGNED' }))).toEqual([
        'apple',
        'beautiful',
        'book',
      ]);
      expect((await search({ cefrLevels: 'B3' })).status).toBe(422);
      expect(
        (await search({ categoryIds: 'nope' })).body.errors[0],
      ).toMatchObject({ field: 'categoryIds[0]' });
    });

    it('applies combined Sense-level filters to the SAME sense', async () => {
      expect(
        words(await search({ partOfSpeech: 'VERB', cefrLevels: 'A1' })),
      ).toEqual([]);
      expect(
        words(await search({ partOfSpeech: 'VERB', cefrLevels: 'B2' })),
      ).toEqual(['book']);
      expect(
        words(
          await search({
            partOfSpeech: 'NOUN',
            cefrLevels: 'A1',
            categoryIds: education,
          }),
        ),
      ).toEqual(['book']);
      expect(
        words(await search({ partOfSpeech: 'VERB', categoryIds: education })),
      ).toEqual([]);
      expect(
        words(
          await search({
            partOfSpeech: 'VERB',
            categoryIds: travel,
            cefrLevels: 'B2',
          }),
        ),
      ).toEqual(['book']);
    });

    it('filters by status and hides archived entries by default', async () => {
      expect(words(await search({ status: 'INACTIVE' }))).toEqual(['quiet']);
      await t.delete(`/admin/vocabulary/${ids.apple}`, { token: admin.token });
      expect(words(await search({}))).not.toContain('apple');
      expect(words(await search({ status: 'ARCHIVED' }))).toEqual(['apple']);
      await t.post(`/admin/vocabulary/${ids.apple}/restore`, {
        token: admin.token,
        body: {},
      });
      expect(words(await search({}))).toContain('apple');
    });

    it('sorts by whitelisted fields only and paginates', async () => {
      const asc = await search({ sortBy: 'word', sortOrder: 'asc' });
      expect(asc.body.data.map((row: { word: string }) => row.word)).toEqual(
        asc.body.data
          .map((row: { word: string }) => row.word)
          .sort((a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)),
      );
      const desc = await search({ sortBy: 'word', sortOrder: 'DESC' });
      expect(desc.body.data.map((row: { word: string }) => row.word)).toEqual(
        asc.body.data.map((row: { word: string }) => row.word).reverse(),
      );
      expect((await search({ sortBy: 'word; DROP' })).status).toBe(422);
      expect((await search({ sortBy: 'passwordHash' })).status).toBe(422);
      const first = await search({
        sortBy: 'word',
        sortOrder: 'ASC',
        limit: 10,
        page: 1,
      });
      expect(first.body.meta.pagination.totalItems).toBe(5);
      const bigger = await t.get('/admin/vocabulary', {
        token: admin.token,
        query: { search: tag, limit: 10, page: 2 },
      });
      expect(bigger.body.data).toEqual([]);
      expect(bigger.body.meta.pagination).toMatchObject({
        hasPreviousPage: true,
      });
      expect((await search({ limit: 500 })).status).toBe(422);
    });

    it('retrieves the full nested detail with ids, labels, categories, notes and ordered examples', async () => {
      const response = await t.get(`/admin/vocabulary/${ids.book}`, {
        token: admin.token,
      });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        code: 'VOCABULARY_FETCHED',
        data: {
          id: ids.book,
          word: `${tag}-book`,
          status: 'ACTIVE',
          version: 1,
        },
      });
      expect(response.body.data).toEqual(
        expect.objectContaining({
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
          archivedAt: null,
        }),
      );
      expect(response.body.data.senses).toHaveLength(2);
      for (const sense of response.body.data.senses) {
        expect(sense.id).toMatch(/^[0-9a-f-]{36}$/);
        expect(sense.examples[0].id).toMatch(/^[0-9a-f-]{36}$/);
        expect(sense).toHaveProperty('partOfSpeechLabel');
        expect(sense).toHaveProperty('usageNote');
      }
      expect(
        (
          await t.get(`/admin/vocabulary/${randomUUID()}`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('VOCABULARY_NOT_FOUND');
      expect(
        (await t.get('/admin/vocabulary/not-a-uuid', { token: admin.token }))
          .status,
      ).toBe(400);
    });

    it('serves form/filter options with labels, UNASSIGNED and only active categories', async () => {
      const response = await t.get('/admin/vocabulary/options', {
        token: admin.token,
      });
      expect(response.status).toBe(200);
      expect(response.body.data.partsOfSpeech).toContainEqual({
        value: 'NOUN',
        label: 'Danh từ',
      });
      expect(response.body.data.partsOfSpeech).toContainEqual({
        value: 'VERB',
        label: 'Động từ',
      });
      expect(response.body.data.partsOfSpeech).toContainEqual({
        value: 'ADJECTIVE',
        label: 'Tính từ',
      });
      expect(response.body.data.partsOfSpeech).toHaveLength(11);
      expect(
        response.body.data.cefrLevels.map(
          (item: { value: string }) => item.value,
        ),
      ).toEqual(['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
      expect(response.body.data.cefrFilterOptions.at(-1)).toEqual({
        value: 'UNASSIGNED',
        label: 'Chưa gán',
      });
      expect(response.body.data.categories).toHaveLength(12);
    });
  });

  describe('update (PUT aggregate)', () => {
    const putBody = (
      entry: Awaited<ReturnType<typeof createOk>>,
      senses: SenseBody[],
      extra: Record<string, unknown> = {},
    ) => ({
      version: entry.version,
      word: entry.word,
      senses,
      ...extra,
    });
    const asBody = (entry: Awaited<ReturnType<typeof createOk>>): SenseBody[] =>
      entry.senses.map((sense) => ({
        id: sense.id,
        partOfSpeech: sense.partOfSpeech,
        ipaUS: (sense as unknown as SenseBody).ipaUS,
        ipaUK: (sense as unknown as SenseBody).ipaUK ?? null,
        meaningVi: sense.meaningVi,
        cefrLevel: (sense as unknown as SenseBody).cefrLevel ?? null,
        usageNote: (sense as unknown as SenseBody).usageNote ?? null,
        categoryIds: sense.categories.map((category) => category.id),
        examples: sense.examples.map((example) => ({
          id: example.id,
          exampleEn: example.exampleEn,
          exampleVi: (example as unknown as Example).exampleVi,
        })),
      }));
    const put = (id: string, body: unknown, token = admin.token) =>
      t.put(`/admin/vocabulary/${id}`, { token, body });

    it('updates the entry and an existing sense while preserving every id, and increments the version', async () => {
      const entry = await createOk(`upd-${unique()}`, [
        noun({ categoryIds: [education] }),
        verb(),
      ]);
      const body = asBody(entry);
      body[0]!.meaningVi = 'Sách (đã sửa)';
      body[0]!.cefrLevel = 'B1';
      body[0]!.usageNote = 'Ghi chú mới';
      body[0]!.categoryIds = [education, travel];
      const response = await put(
        entry.id,
        putBody(entry, body, { word: `${entry.word}-renamed` }),
      );
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(response.body).toMatchObject({
        code: 'VOCABULARY_UPDATED',
        data: {
          id: entry.id,
          version: entry.version + 1,
          word: `${entry.word}-renamed`,
        },
      });
      const updated = response.body.data;
      expect(updated.senses.map((sense: { id: string }) => sense.id)).toEqual(
        entry.senses.map((sense) => sense.id),
      );
      expect(updated.senses[0]).toMatchObject({
        meaningVi: 'Sách (đã sửa)',
        cefrLevel: 'B1',
        usageNote: 'Ghi chú mới',
      });
      expect(
        updated.senses[0].categories
          .map((category: { id: string }) => category.id)
          .sort(),
      ).toEqual([education, travel].sort());
      expect(updated.senses[0].examples[0].id).toBe(
        entry.senses[0]!.examples[0]!.id,
      );
      const logs = await t.source
        .getRepository(AuditLog)
        .find({ where: { action: 'VOCABULARY_UPDATED', targetId: entry.id } });
      expect(logs).toHaveLength(1);
    });

    it('adds a new sense during update (new ids only for new children)', async () => {
      const entry = await createOk(`add-sense-${unique()}`, [noun()]);
      const body = asBody(entry);
      body.push(verb({ meaningVi: 'Nghĩa mới thêm' }));
      const response = await put(entry.id, putBody(entry, body));
      expect(response.status).toBe(200);
      expect(response.body.data.senses).toHaveLength(2);
      expect(response.body.data.senses[0].id).toBe(entry.senses[0]!.id);
      expect(entry.senses.map((sense) => sense.id)).not.toContain(
        response.body.data.senses[1].id,
      );
    });

    it('adds an example to an existing sense and keeps the existing example id', async () => {
      const entry = await createOk(`add-ex-${unique()}`, [noun()]);
      const body = asBody(entry);
      body[0]!.examples.push({
        exampleEn: 'A brand new example.',
        exampleVi: 'Một ví dụ hoàn toàn mới.',
      });
      const response = await put(entry.id, putBody(entry, body));
      expect(response.status).toBe(200);
      const examples = response.body.data.senses[0].examples;
      expect(examples).toHaveLength(2);
      expect(examples[0].id).toBe(entry.senses[0]!.examples[0]!.id);
      expect(examples[1].sortOrder).toBe(1);
    });

    it('edits an example in place and reorders examples keeping ids', async () => {
      const entry = await createOk(`ex-order-${unique()}`, [
        noun({
          examples: [
            { exampleEn: 'First.', exampleVi: 'Một.' },
            { exampleEn: 'Second.', exampleVi: 'Hai.' },
          ],
        }),
      ]);
      const body = asBody(entry);
      body[0]!.examples = [
        body[0]!.examples[1]!,
        { ...body[0]!.examples[0]!, exampleEn: 'First (edited).' },
      ];
      const response = await put(entry.id, putBody(entry, body));
      expect(response.status).toBe(200);
      const examples = response.body.data.senses[0].examples;
      expect(
        examples.map((example: { exampleEn: string }) => example.exampleEn),
      ).toEqual(['Second.', 'First (edited).']);
      expect(examples.map((example: { id: string }) => example.id)).toEqual([
        entry.senses[0]!.examples[1]!.id,
        entry.senses[0]!.examples[0]!.id,
      ]);
    });

    it('lets two senses swap meanings in one request (no transient unique violation)', async () => {
      const entry = await createOk(`swap-${unique()}`, [
        noun({ meaningVi: 'Alpha' }),
        noun({
          meaningVi: 'Beta',
          examples: [{ exampleEn: 'B.', exampleVi: 'B.' }],
        }),
      ]);
      const body = asBody(entry);
      body[0]!.meaningVi = 'Beta';
      body[1]!.meaningVi = 'Alpha';
      const response = await put(entry.id, putBody(entry, body));
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(
        response.body.data.senses.map(
          (sense: { meaningVi: string }) => sense.meaningVi,
        ),
      ).toEqual(['Beta', 'Alpha']);
    });

    it('removes a sense safely only when declared; archived rows stay for history and the meaning can be re-added', async () => {
      const entry = await createOk(`rm-sense-${unique()}`, [
        noun({ meaningVi: 'Giữ lại' }),
        verb({ meaningVi: 'Sẽ xóa' }),
      ]);
      const kept = asBody(entry).slice(0, 1);
      const removedId = entry.senses[1]!.id;
      // A partial payload is rejected instead of silently deleting content.
      const accidental = await put(entry.id, putBody(entry, kept));
      expect(accidental.status).toBe(422);
      expect(accidental.body.errors).toContainEqual(
        expect.objectContaining({
          field: 'senses',
          code: 'UNDECLARED_SENSE_REMOVAL',
        }),
      );
      expect((await detail(entry.id)).senses).toHaveLength(2);
      const response = await put(
        entry.id,
        putBody(entry, kept, { removedSenseIds: [removedId] }),
      );
      expect(response.status).toBe(200);
      expect(response.body.data.senses).toHaveLength(1);
      const archived: Array<{ archived_at: Date | null }> =
        await t.source.query(
          'SELECT archived_at FROM vocabulary_senses WHERE id = $1',
          [removedId],
        );
      expect(archived[0]!.archived_at).not.toBeNull();
      // The archived identity is free again: re-adding creates a NEW record.
      const again = await put(
        entry.id,
        putBody({ ...entry, version: response.body.data.version }, [
          ...kept,
          verb({ meaningVi: 'Sẽ xóa' }),
        ]),
      );
      expect(again.status, JSON.stringify(again.body)).toBe(200);
      expect(again.body.data.senses).toHaveLength(2);
      expect(again.body.data.senses[1].id).not.toBe(removedId);
    });

    it('removes an example safely only when declared and never leaves a sense without examples', async () => {
      const entry = await createOk(`rm-ex-${unique()}`, [
        noun({
          examples: [
            { exampleEn: 'Keep.', exampleVi: 'Giữ.' },
            { exampleEn: 'Drop.', exampleVi: 'Bỏ.' },
          ],
        }),
      ]);
      const [keep, drop] = entry.senses[0]!.examples;
      const base = asBody(entry);
      const partial = [{ ...base[0]!, examples: [base[0]!.examples[0]!] }];
      expect(
        (await put(entry.id, putBody(entry, partial))).body.errors,
      ).toContainEqual(
        expect.objectContaining({
          field: 'senses[0].examples',
          code: 'UNDECLARED_EXAMPLE_REMOVAL',
        }),
      );
      const ok = await put(
        entry.id,
        putBody(entry, [
          {
            ...base[0]!,
            examples: [base[0]!.examples[0]!],
            removedExampleIds: [drop!.id],
          },
        ]),
      );
      expect(ok.status).toBe(200);
      expect(
        ok.body.data.senses[0].examples.map(
          (example: { id: string }) => example.id,
        ),
      ).toEqual([keep!.id]);
      const none = await put(
        entry.id,
        putBody({ ...entry, version: ok.body.data.version }, [
          { ...base[0]!, examples: [], removedExampleIds: [keep!.id] },
        ]),
      );
      expect(none.status).toBe(422);
      expect(none.body.errors[0].code).toBe('VOCABULARY_EXAMPLE_REQUIRED');
    });

    it('rejects child ids that belong to another entry (cross-entry manipulation)', async () => {
      const first = await createOk(`own-a-${unique()}`, [
        noun({ meaningVi: 'A' }),
      ]);
      const second = await createOk(`own-b-${unique()}`, [
        noun({ meaningVi: 'B' }),
      ]);
      const foreignSense = asBody(second);
      const response = await put(
        first.id,
        putBody(first, [...asBody(first), foreignSense[0]!]),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toContainEqual(
        expect.objectContaining({
          field: 'senses[1].id',
          code: 'FOREIGN_SENSE',
        }),
      );
      const foreignExample = asBody(first);
      foreignExample[0]!.examples.push({
        id: second.senses[0]!.examples[0]!.id,
        exampleEn: 'Stolen example.',
        exampleVi: 'Ví dụ bị đánh cắp.',
      });
      const response2 = await put(first.id, putBody(first, foreignExample));
      expect(response2.body.errors).toContainEqual(
        expect.objectContaining({ code: 'FOREIGN_EXAMPLE' }),
      );
      const foreignRemoval = await put(
        first.id,
        putBody(first, asBody(first), {
          removedSenseIds: [second.senses[0]!.id],
        }),
      );
      expect(foreignRemoval.status).toBe(422);
      const untouched = await detail(second.id);
      expect(untouched.senses).toHaveLength(1);
      expect(untouched.version).toBe(1);
    });

    it('rejects a stale version with 409 and does not overwrite newer data', async () => {
      const entry = await createOk(`ver-${unique()}`);
      const body = asBody(entry);
      const first = await put(
        entry.id,
        putBody(entry, body, { word: `${entry.word}-v2` }),
      );
      expect(first.status).toBe(200);
      const stale = await put(
        entry.id,
        putBody(entry, body, { word: `${entry.word}-stale` }),
      );
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({
        code: 'RESOURCE_VERSION_CONFLICT',
        message:
          'Dữ liệu đã được cập nhật bởi một thao tác khác. Vui lòng tải lại trước khi lưu.',
      });
      expect((await detail(entry.id)).word).toBe(`${entry.word}-v2`);
      // Two editors racing with the same version: exactly one wins.
      const current = (await detail(entry.id)) as {
        version: number;
        word: string;
      };
      const race = await Promise.all([
        put(entry.id, {
          version: current.version,
          word: `${entry.word}-r1`,
          senses: body,
        }),
        put(entry.id, {
          version: current.version,
          word: `${entry.word}-r2`,
          senses: body,
        }),
      ]);
      expect(
        race.map((response) => response.status).sort((a, b) => a - b),
      ).toEqual([200, 409]);
    });

    it('rejects renaming to an existing word and validates the payload like create', async () => {
      const taken = await createOk(`taken-${unique()}`);
      const entry = await createOk(`rename-${unique()}`);
      const clash = await put(
        entry.id,
        putBody(entry, asBody(entry), { word: taken.word.toUpperCase() }),
      );
      expect(clash.status).toBe(409);
      expect(clash.body.code).toBe('VOCABULARY_ALREADY_EXISTS');
      expect(
        (await put(entry.id, putBody(entry, asBody(entry), { word: '' })))
          .status,
      ).toBe(422);
      expect(
        (await put(entry.id, { word: entry.word, senses: asBody(entry) })).body
          .errors[0],
      ).toMatchObject({ field: 'version' });
      expect(
        (
          await put(
            entry.id,
            putBody(entry, asBody(entry), { status: 'ARCHIVED' }),
          )
        ).body.errors[0].code,
      ).toBe('UNKNOWN_FIELD');
      const dupSense = asBody(entry);
      dupSense.push(noun({ meaningVi: dupSense[0]!.meaningVi }));
      expect((await put(entry.id, putBody(entry, dupSense))).body.code).toBe(
        'VOCABULARY_SENSE_DUPLICATE',
      );
    });

    it('does not bump the version for a no-op update and refuses edits of archived entries', async () => {
      const entry = await createOk(`noop-${unique()}`);
      const same = await put(entry.id, putBody(entry, asBody(entry)));
      expect(same.status).toBe(200);
      expect(same.body.data.version).toBe(entry.version);
      await t.delete(`/admin/vocabulary/${entry.id}`, { token: admin.token });
      const archived = await put(
        entry.id,
        putBody({ ...entry, version: entry.version + 1 }, asBody(entry)),
      );
      expect(archived.status).toBe(409);
      expect(archived.body.code).toBe('VOCABULARY_ARCHIVED');
      expect(
        (await put(randomUUID(), putBody(entry, asBody(entry)))).body.code,
      ).toBe('VOCABULARY_NOT_FOUND');
    });

    it('keeps existing category links on inactive categories but blocks new ones', async () => {
      const topic = await t.post('/admin/vocabulary/categories', {
        token: admin.token,
        body: { name: `Soon inactive ${unique()}` },
      });
      const entry = await createOk(`inact-${unique()}`, [
        noun({ categoryIds: [topic.body.data.id] }),
      ]);
      await t.patch(
        `/admin/vocabulary/categories/${topic.body.data.id}/status`,
        { token: admin.token, body: { status: 'INACTIVE' } },
      );
      const keep = await put(
        entry.id,
        putBody(entry, asBody(entry), { word: `${entry.word}-k` }),
      );
      expect(keep.status, JSON.stringify(keep.body)).toBe(200);
      expect(keep.body.data.senses[0].categories[0].id).toBe(
        topic.body.data.id,
      );
      const other = await createOk(`inact2-${unique()}`);
      const blocked = asBody(other);
      blocked[0]!.categoryIds = [topic.body.data.id];
      expect((await put(other.id, putBody(other, blocked))).body.code).toBe(
        'VOCABULARY_CATEGORY_INACTIVE',
      );
      const drop = asBody(keep.body.data);
      drop[0]!.categoryIds = [];
      const removed = await put(entry.id, {
        version: keep.body.data.version,
        word: keep.body.data.word,
        senses: drop,
      });
      expect(removed.body.data.senses[0].categories).toEqual([]);
    });
  });

  describe('status, archive, restore, bulk', () => {
    it('toggles ACTIVE/INACTIVE, bumps the version, rejects no-ops', async () => {
      const entry = await createOk(`st-${unique()}`);
      const off = await t.patch(`/admin/vocabulary/${entry.id}/status`, {
        token: admin.token,
        body: { status: 'INACTIVE' },
      });
      expect(off.body).toMatchObject({
        code: 'VOCABULARY_STATUS_CHANGED',
        data: { status: 'INACTIVE', version: 2 },
      });
      expect(
        (
          await t.patch(`/admin/vocabulary/${entry.id}/status`, {
            token: admin.token,
            body: { status: 'INACTIVE' },
          })
        ).body.code,
      ).toBe('VOCABULARY_INVALID_STATUS');
      expect(
        (
          await t.patch(`/admin/vocabulary/${entry.id}/status`, {
            token: admin.token,
            body: { status: 'ARCHIVED' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.patch(`/admin/vocabulary/${entry.id}/status`, {
            token: admin.token,
            body: { status: 'ACTIVE' },
          })
        ).body.data.status,
      ).toBe('ACTIVE');
    });

    it('archives softly (everything preserved), blocks edits, then restores', async () => {
      const entry = await createOk(`arch-${unique()}`, [
        noun({ categoryIds: [education] }),
        verb(),
      ]);
      const archived = await t.delete(`/admin/vocabulary/${entry.id}`, {
        token: admin.token,
      });
      expect(archived.status).toBe(200);
      expect(archived.body).toMatchObject({
        code: 'VOCABULARY_ARCHIVED',
        message: 'Lưu trữ từ vựng thành công.',
        data: { id: entry.id, status: 'ARCHIVED' },
      });
      expect(archived.body.data.archivedAt).toEqual(expect.any(String));
      expect(archived.body.data.senses).toHaveLength(2);
      const preserved = await counts();
      expect(preserved.senses).toBeGreaterThan(0);
      const links: unknown[] = await t.source.query(
        'SELECT 1 FROM vocabulary_sense_categories sc JOIN vocabulary_senses s ON s.id = sc.sense_id WHERE s.entry_id = $1',
        [entry.id],
      );
      expect(links).toHaveLength(1);
      expect(
        (
          await t.delete(`/admin/vocabulary/${entry.id}`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('VOCABULARY_ARCHIVED');
      expect(
        (
          await t.patch(`/admin/vocabulary/${entry.id}/status`, {
            token: admin.token,
            body: { status: 'INACTIVE' },
          })
        ).body.code,
      ).toBe('VOCABULARY_ARCHIVED');
      const restored = await t.post(`/admin/vocabulary/${entry.id}/restore`, {
        token: admin.token,
      });
      expect(restored.body).toMatchObject({
        code: 'VOCABULARY_RESTORED',
        data: { id: entry.id, status: 'ACTIVE', archivedAt: null },
      });
      expect(
        restored.body.data.senses.map((sense: { id: string }) => sense.id),
      ).toEqual(entry.senses.map((sense) => sense.id));
      expect(
        (
          await t.post(`/admin/vocabulary/${entry.id}/restore`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('VOCABULARY_INVALID_STATUS');
      for (const action of ['VOCABULARY_ARCHIVED', 'VOCABULARY_RESTORED'])
        expect(
          await t.source
            .getRepository(AuditLog)
            .count({ where: { action, targetId: entry.id } }),
        ).toBe(1);
    });

    it('bulk-updates status atomically, is idempotent and fails whole on a bad target', async () => {
      const [a, b, c] = await Promise.all([
        createOk(`bk-${unique()}`),
        createOk(`bk-${unique()}`),
        createOk(`bk-${unique()}`),
      ]);
      const response = await t.post('/admin/vocabulary/bulk-status', {
        token: admin.token,
        body: { ids: [a.id, b.id, c.id], status: 'INACTIVE' },
      });
      expect(response.body).toMatchObject({
        code: 'VOCABULARY_BULK_STATUS_UPDATED',
        data: { affectedCount: 3 },
      });
      expect(response.body.data.updatedIds.sort()).toEqual(
        [a.id, b.id, c.id].sort(),
      );
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: { ids: [a.id], status: 'INACTIVE' },
          })
        ).body.data.affectedCount,
      ).toBe(0);
      const missing = await t.post('/admin/vocabulary/bulk-status', {
        token: admin.token,
        body: { ids: [a.id, randomUUID()], status: 'ACTIVE' },
      });
      expect(missing.status).toBe(404);
      expect(missing.body.errors[0].field).toBe('ids[1]');
      expect((await detail(a.id)).status).toBe('INACTIVE');
      await t.delete(`/admin/vocabulary/${c.id}`, { token: admin.token });
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: { ids: [a.id, c.id], status: 'ACTIVE' },
          })
        ).body.code,
      ).toBe('VOCABULARY_ARCHIVED');
      expect((await detail(a.id)).status).toBe('INACTIVE');
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: { ids: [], status: 'ACTIVE' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: { ids: [a.id, a.id], status: 'ACTIVE' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: {
              ids: Array.from({ length: 101 }, () => randomUUID()),
              status: 'ACTIVE',
            },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.post('/admin/vocabulary/bulk-status', {
            token: admin.token,
            body: { ids: ['x'], status: 'ACTIVE' },
          })
        ).body.errors[0].field,
      ).toBe('ids[0]');
    });
  });

  it('protects every vocabulary endpoint from anonymous callers', async () => {
    const id = randomUUID();
    const calls = [
      t.get('/admin/vocabulary'),
      t.post('/admin/vocabulary', { body: {} }),
      t.get('/admin/vocabulary/options'),
      t.get(`/admin/vocabulary/${id}`),
      t.put(`/admin/vocabulary/${id}`, { body: {} }),
      t.patch(`/admin/vocabulary/${id}/status`, { body: {} }),
      t.delete(`/admin/vocabulary/${id}`),
      t.post(`/admin/vocabulary/${id}/restore`),
      t.post('/admin/vocabulary/bulk-status', { body: {} }),
    ];
    for (const response of await Promise.all(calls))
      expect(response.status).toBe(401);
  });
});
