import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { parseEnvironment } from '../../src/config/env.validation.js';
import { RecordStatus } from '../../src/database/entities/enums.js';
import {
  insertEntry,
  insertEntryAggregate,
  insertSense,
} from '../../src/modules/vocabulary/vocabulary-persistence.js';
import { testEnvironment } from '../fixtures/environment.js';
import { assertInfraTestEnvironment } from '../setup/infra-safety.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../setup/isolated-database.js';
import {
  VocabularyEntry,
  VocabularySense,
} from '../../src/database/entities/vocabulary.entities.js';

const env = () => parseEnvironment({ ...testEnvironment(), ...process.env });

describe('database integrity (constraints, transactions, soft deletion; real PostgreSQL)', () => {
  let database: IsolatedDatabase;
  let source: DataSource;
  beforeAll(async () => {
    assertInfraTestEnvironment(process.env);
    database = await createIsolatedDatabase(env());
    source = database.source;
    await source.runMigrations({ transaction: 'all' });
  });
  afterAll(async () => {
    await database?.dispose();
  });

  const sql = (statement: string, parameters: unknown[] = []) =>
    source.query(statement, parameters);
  const entryRow = (word: string, id = randomUUID()) =>
    sql(
      `INSERT INTO vocabulary_entries (id, word, normalized_word) VALUES ($1, $2, $3)`,
      [id, word, word.toLowerCase()],
    ).then(() => id);
  const senseRow = (
    entryId: string,
    meaning = 'nghĩa',
    pos = 'NOUN',
    archived = false,
  ) => {
    const id = randomUUID();
    return sql(
      `INSERT INTO vocabulary_senses (id, entry_id, part_of_speech, ipa_us, meaning_vi, normalized_meaning_vi, archived_at) VALUES ($1, $2, $3, '/x/', $4, $4, ${archived ? 'now()' : 'NULL'})`,
      [id, entryId, pos, meaning],
    ).then(() => id);
  };
  const userRow = (
    over: {
      email?: string;
      role?: string;
      status?: string;
      archived?: boolean;
    } = {},
  ) => {
    const id = randomUUID();
    const email = over.email ?? `${id}@example.test`;
    return sql(
      `INSERT INTO users (id, full_name, email, normalized_email, role, status, archived_at) VALUES ($1, 'N', $2, $2, $3, $4, ${over.archived ? 'now()' : 'NULL'})`,
      [id, email, over.role ?? 'LEARNER', over.status ?? 'ACTIVE'],
    ).then(() => id);
  };

  describe('users and sessions', () => {
    it('enforces unique normalized email, valid roles/status and archive consistency', async () => {
      await userRow({ email: 'unique@example.test' });
      await expect(
        userRow({ email: 'unique@example.test' }),
      ).rejects.toMatchObject({ constraint: 'users_normalized_email_unique' });
      await expect(userRow({ role: 'ROOT' })).rejects.toMatchObject({
        constraint: 'users_role_valid',
      });
      await expect(userRow({ status: 'DELETED' })).rejects.toMatchObject({
        constraint: 'users_status_valid',
      });
      await expect(userRow({ status: 'ARCHIVED' })).rejects.toMatchObject({
        constraint: 'users_archived_consistent',
      });
      await expect(
        userRow({ status: 'ACTIVE', archived: true }),
      ).rejects.toMatchObject({ constraint: 'users_archived_consistent' });
      await expect(
        userRow({ email: 'Upper@Example.test' }),
      ).rejects.toMatchObject({ constraint: 'users_normalized_email_lower' });
      await expect(
        userRow({ status: 'ARCHIVED', archived: true }),
      ).resolves.toBeTruthy();
    });

    it('allows credential-less learners (null password hash) and stores sessions by hash only', async () => {
      const learner = await userRow();
      const rows: Array<{ password_hash: string | null }> = await sql(
        'SELECT password_hash FROM users WHERE id = $1',
        [learner],
      );
      expect(rows[0]!.password_hash).toBeNull();
      const session = randomUUID();
      await sql(
        `INSERT INTO auth_sessions (id, user_id, token_hash, family_id, expires_at) VALUES ($1, $2, $3, $1, now() + interval '1 day')`,
        [session, learner, 'a'.repeat(64)],
      );
      await expect(
        sql(
          `INSERT INTO auth_sessions (id, user_id, token_hash, family_id, expires_at) VALUES ($1, $2, $3, $1, now())`,
          [randomUUID(), learner, 'a'.repeat(64)],
        ),
      ).rejects.toMatchObject({
        constraint: 'auth_sessions_token_hash_unique',
      });
      await expect(
        sql(
          `INSERT INTO auth_sessions (id, user_id, token_hash, family_id, expires_at) VALUES ($1, $2, 'b', $1, now())`,
          [randomUUID(), randomUUID()],
        ),
      ).rejects.toMatchObject({ code: '23503' });
    });

    it('keeps audit history: users cannot be physically deleted while audit rows reference them', async () => {
      const actor = await userRow();
      await sql(
        `INSERT INTO audit_logs (id, actor_id, action, target_type) VALUES ($1, $2, 'USER_CREATED', 'USER')`,
        [randomUUID(), actor],
      );
      await expect(
        sql('DELETE FROM users WHERE id = $1', [actor]),
      ).rejects.toMatchObject({ code: '23503' });
    });
  });

  describe('vocabulary entries, senses and examples', () => {
    it('enforces unique normalized words (archived entries included), version and status checks', async () => {
      await entryRow('Book');
      await expect(entryRow('book')).rejects.toMatchObject({
        constraint: 'vocabulary_entries_normalized_word_unique',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_entries (id, word, normalized_word, status) VALUES ($1, 'x1', 'x1', 'GONE')`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_entries_status_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_entries (id, word, normalized_word, version) VALUES ($1, 'x2', 'x2', 0)`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_entries_version_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_entries (id, word, normalized_word, status) VALUES ($1, 'x3', 'x3', 'ARCHIVED')`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_entries_archived_consistent',
      });
      await sql(
        `UPDATE vocabulary_entries SET status = 'ARCHIVED', archived_at = now() WHERE normalized_word = 'book'`,
      );
      await expect(entryRow('BOOK')).rejects.toMatchObject({
        constraint: 'vocabulary_entries_normalized_word_unique',
      });
    });

    it('identifies a sense by entry + part of speech + normalized meaning, but only while it is active', async () => {
      const entry = await entryRow(`sense-${randomUUID()}`);
      await senseRow(entry, 'quyển sách', 'NOUN');
      await expect(senseRow(entry, 'quyển sách', 'NOUN')).rejects.toMatchObject(
        { constraint: 'vocabulary_senses_identity_unique' },
      );
      await expect(senseRow(entry, 'quyển sách', 'VERB')).resolves.toBeTruthy();
      await expect(senseRow(entry, 'nghĩa khác', 'NOUN')).resolves.toBeTruthy();
      const other = await entryRow(`sense2-${randomUUID()}`);
      await expect(senseRow(other, 'quyển sách', 'NOUN')).resolves.toBeTruthy();
      // An archived (removed) sense frees its identity; archived duplicates may coexist.
      await sql(
        `UPDATE vocabulary_senses SET archived_at = now() WHERE entry_id = $1 AND part_of_speech = 'NOUN' AND normalized_meaning_vi = 'quyển sách'`,
        [entry],
      );
      await expect(senseRow(entry, 'quyển sách', 'NOUN')).resolves.toBeTruthy();
      await expect(
        senseRow(entry, 'quyển sách', 'NOUN', true),
      ).resolves.toBeTruthy();
    });

    it('rejects invalid part of speech, CEFR and negative sort order', async () => {
      const entry = await entryRow(`check-${randomUUID()}`);
      await expect(senseRow(entry, 'a', 'NOUNN')).rejects.toMatchObject({
        constraint: 'vocabulary_senses_part_of_speech_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_senses (id, entry_id, part_of_speech, ipa_us, meaning_vi, normalized_meaning_vi, cefr_level) VALUES ($1, $2, 'NOUN', '/x/', 'm', 'm', 'B3')`,
          [randomUUID(), entry],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_senses_cefr_level_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_senses (id, entry_id, part_of_speech, ipa_us, meaning_vi, normalized_meaning_vi, sort_order) VALUES ($1, $2, 'NOUN', '/x/', 'm2', 'm2', -1)`,
          [randomUUID(), entry],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_senses_sort_order_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_senses (id, entry_id, part_of_speech, ipa_us, meaning_vi, normalized_meaning_vi, cefr_level) VALUES ($1, $2, 'NOUN', '/x/', 'm3', 'm3', NULL)`,
          [randomUUID(), entry],
        ),
      ).resolves.toBeTruthy();
    });

    it('identifies an example by sense + normalized English/Vietnamese while active', async () => {
      const entry = await entryRow(`ex-${randomUUID()}`);
      const sense = await senseRow(entry);
      const example = (en: string, vi: string, archived = false) =>
        sql(
          `INSERT INTO vocabulary_examples (id, sense_id, example_en, example_vi, normalized_example_en, normalized_example_vi, archived_at) VALUES ($1, $2, $3, $4, $3, $4, ${archived ? 'now()' : 'NULL'})`,
          [randomUUID(), sense, en, vi],
        );
      await example('hello.', 'xin chào.');
      await expect(example('hello.', 'xin chào.')).rejects.toMatchObject({
        constraint: 'vocabulary_examples_identity_unique',
      });
      await expect(example('hello.', 'chào bạn.')).resolves.toBeTruthy();
      await expect(example('hello.', 'xin chào.', true)).resolves.toBeTruthy();
    });

    it('never cascades deletion of valuable content (RESTRICT)', async () => {
      const entry = await entryRow(`keep-${randomUUID()}`);
      const sense = await senseRow(entry);
      await sql(
        `INSERT INTO vocabulary_examples (id, sense_id, example_en, example_vi, normalized_example_en, normalized_example_vi) VALUES ($1, $2, 'a', 'b', 'a', 'b')`,
        [randomUUID(), sense],
      );
      await expect(
        sql('DELETE FROM vocabulary_entries WHERE id = $1', [entry]),
      ).rejects.toMatchObject({ code: '23001' });
      await expect(
        sql('DELETE FROM vocabulary_senses WHERE id = $1', [sense]),
      ).rejects.toMatchObject({ code: '23001' });
      const rows: unknown[] = await sql(
        'SELECT 1 FROM vocabulary_examples WHERE sense_id = $1',
        [sense],
      );
      expect(rows).toHaveLength(1);
    });
  });

  describe('categories and sense links', () => {
    const category = (name: string, slug: string) => {
      const id = randomUUID();
      return sql(
        `INSERT INTO vocabulary_categories (id, name, normalized_name, slug) VALUES ($1, $2, $3, $4)`,
        [id, name, name.toLowerCase(), slug],
      ).then(() => id);
    };

    it('enforces unique slug and normalized name plus status/order checks', async () => {
      const slug = `slug-${randomUUID().slice(0, 6)}`;
      await category(`Name ${slug}`, slug);
      await expect(category(`Other ${slug}`, slug)).rejects.toMatchObject({
        constraint: 'vocabulary_categories_slug_unique',
      });
      await expect(category(`NAME ${slug}`, `${slug}-2`)).rejects.toMatchObject(
        { constraint: 'vocabulary_categories_normalized_name_unique' },
      );
      await expect(
        sql(
          `INSERT INTO vocabulary_categories (id, name, normalized_name, slug, status) VALUES ($1, 'q', 'q', 'q', 'GONE')`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_categories_status_valid',
      });
      await expect(
        sql(
          `INSERT INTO vocabulary_categories (id, name, normalized_name, slug, sort_order) VALUES ($1, 'r', 'r', 'r', -5)`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_categories_sort_order_valid',
      });
    });

    it('prevents duplicate links, orphan links and deleting a referenced category or sense', async () => {
      const topic = await category(
        `Linked ${randomUUID()}`,
        `linked-${randomUUID().slice(0, 6)}`,
      );
      const entry = await entryRow(`link-${randomUUID()}`);
      const sense = await senseRow(entry);
      await sql(
        'INSERT INTO vocabulary_sense_categories (sense_id, category_id) VALUES ($1, $2)',
        [sense, topic],
      );
      await expect(
        sql(
          'INSERT INTO vocabulary_sense_categories (sense_id, category_id) VALUES ($1, $2)',
          [sense, topic],
        ),
      ).rejects.toMatchObject({ code: '23505' });
      await expect(
        sql(
          'INSERT INTO vocabulary_sense_categories (sense_id, category_id) VALUES ($1, $2)',
          [sense, randomUUID()],
        ),
      ).rejects.toMatchObject({ code: '23503' });
      await expect(
        sql('DELETE FROM vocabulary_categories WHERE id = $1', [topic]),
      ).rejects.toMatchObject({ code: '23001' });
      await expect(
        sql('DELETE FROM vocabulary_senses WHERE id = $1', [sense]),
      ).rejects.toMatchObject({ code: '23001' });
    });
  });

  describe('import staging', () => {
    it('persists batches/rows, enforces status and row uniqueness, and cascades rows only', async () => {
      const creator = await userRow({ role: 'ADMIN' });
      const batch = randomUUID();
      await sql(
        `INSERT INTO vocabulary_import_batches (id, file_name, file_type, file_size, file_hash, created_by, expires_at) VALUES ($1, 'f.csv', 'CSV', 10, $2, $3, now() + interval '1 day')`,
        [batch, 'a'.repeat(64), creator],
      );
      await sql(
        `INSERT INTO vocabulary_import_rows (id, batch_id, row_number, raw) VALUES ($1, $2, 2, '{"word":"x"}')`,
        [randomUUID(), batch],
      );
      await expect(
        sql(
          `INSERT INTO vocabulary_import_rows (id, batch_id, row_number, raw) VALUES ($1, $2, 2, '{}')`,
          [randomUUID(), batch],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_import_rows_batch_row_unique',
      });
      await expect(
        sql(
          `UPDATE vocabulary_import_batches SET status = 'DONE' WHERE id = $1`,
          [batch],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_import_batches_status_valid',
      });
      await expect(
        sql(
          `UPDATE vocabulary_import_batches SET file_type = 'PDF' WHERE id = $1`,
          [batch],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_import_batches_file_type_valid',
      });
      await expect(
        sql(
          `UPDATE vocabulary_import_rows SET status = 'MAYBE' WHERE batch_id = $1`,
          [batch],
        ),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_import_rows_status_valid',
      });
      await expect(
        sql('DELETE FROM users WHERE id = $1', [creator]),
      ).rejects.toMatchObject({ code: '23503' });
      await sql('DELETE FROM vocabulary_import_batches WHERE id = $1', [batch]);
      const leftovers: unknown[] = await sql(
        'SELECT 1 FROM vocabulary_import_rows WHERE batch_id = $1',
        [batch],
      );
      expect(leftovers).toHaveLength(0);
    });
  });

  describe('transaction boundaries', () => {
    const counts = async () => {
      const [row]: Array<Record<string, string>> = await sql(
        `SELECT (SELECT count(*) FROM vocabulary_entries) e, (SELECT count(*) FROM vocabulary_senses) s, (SELECT count(*) FROM vocabulary_examples) x, (SELECT count(*) FROM vocabulary_sense_categories) l`,
      );
      return Object.values(row!).map(Number);
    };
    const sense = (categoryIds: string[] = [], meaning = 'nghĩa') => ({
      partOfSpeech: 'NOUN' as never,
      ipaUS: '/x/',
      ipaUK: null,
      meaningVi: meaning,
      cefrLevel: null,
      usageNote: null,
      categoryIds,
      examples: [{ exampleEn: 'A.', exampleVi: 'B.' }],
    });

    it('rolls back the whole aggregate when the last step (category link) fails', async () => {
      const before = await counts();
      await expect(
        source.transaction((manager) =>
          insertEntryAggregate(
            manager,
            {
              word: `txn-${randomUUID()}`,
              status: RecordStatus.ACTIVE,
              senses: [sense(), sense([randomUUID()], 'khác')],
            },
            null,
          ),
        ),
      ).rejects.toMatchObject({ code: '23503' });
      expect(await counts()).toEqual(before);
    });

    it('rolls back when a later sense violates the unique identity (no orphan entry/sense/examples)', async () => {
      const before = await counts();
      const word = `txn2-${randomUUID()}`;
      await expect(
        source.transaction(async (manager) => {
          const entryId = await insertEntry(
            manager,
            word,
            RecordStatus.ACTIVE,
            null,
          );
          await insertSense(manager, entryId, sense([], 'same'), 0);
          await insertSense(manager, entryId, sense([], 'same'), 1);
        }),
      ).rejects.toMatchObject({
        constraint: 'vocabulary_senses_identity_unique',
      });
      expect(await counts()).toEqual(before);
    });

    it('commits a complete aggregate and keeps its stable ids through updates', async () => {
      const word = `txn3-${randomUUID()}`;
      const created = await source.transaction((manager) =>
        insertEntryAggregate(
          manager,
          {
            word,
            status: RecordStatus.ACTIVE,
            senses: [sense(), sense([], 'hai')],
          },
          null,
        ),
      );
      expect(created.senses).toHaveLength(2);
      await source
        .getRepository(VocabularySense)
        .update({ id: created.senses[0]!.senseId }, { ipaUS: '/changed/' });
      const stored = await source.getRepository(VocabularySense).find({
        where: { entryId: created.entryId },
        order: { sortOrder: 'ASC' },
      });
      expect(stored.map((row) => row.id)).toEqual(
        created.senses.map((row) => row.senseId),
      );
      expect(stored[0]!.ipaUS).toBe('/changed/');
    });

    it('supports optimistic concurrency with a guarded UPDATE (stale version updates nothing)', async () => {
      const id = await source.transaction((manager) =>
        insertEntry(manager, `ver-${randomUUID()}`, RecordStatus.ACTIVE, null),
      );
      const guarded = (expected: number) =>
        source
          .getRepository(VocabularyEntry)
          .createQueryBuilder()
          .update()
          .set({ word: 'edited', version: () => 'version + 1' })
          .where('id = :id AND version = :expected', { id, expected })
          .execute();
      expect((await guarded(1)).affected).toBe(1);
      expect((await guarded(1)).affected).toBe(0);
      expect((await guarded(2)).affected).toBe(1);
    });

    it('soft deletion keeps rows, ids and links (archived_at, never DELETE)', async () => {
      const created = await source.transaction((manager) =>
        insertEntryAggregate(
          manager,
          {
            word: `soft-${randomUUID()}`,
            status: RecordStatus.ACTIVE,
            senses: [sense()],
          },
          null,
        ),
      );
      const before = await counts();
      await sql(
        `UPDATE vocabulary_entries SET status = 'ARCHIVED', archived_at = now() WHERE id = $1`,
        [created.entryId],
      );
      expect(await counts()).toEqual(before);
      const rows: Array<{ id: string }> = await sql(
        'SELECT id FROM vocabulary_senses WHERE entry_id = $1',
        [created.entryId],
      );
      expect(rows.map((row) => row.id)).toEqual([created.senses[0]!.senseId]);
    });
  });
});
