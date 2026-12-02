import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { parseEnvironment } from '../../src/config/env.validation.js';
import { CreateUsersAndSessions1793700000000 } from '../../src/database/migrations/1793700000000-CreateUsersAndSessions.js';
import { testEnvironment } from '../fixtures/environment.js';
import { assertInfraTestEnvironment } from '../setup/infra-safety.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../setup/isolated-database.js';

const env = () => parseEnvironment({ ...testEnvironment(), ...process.env });
const EXPECTED_TABLES = [
  'audit_logs',
  'auth_login_attempts',
  'auth_sessions',
  'users',
  'vocabulary_categories',
  'vocabulary_entries',
  'vocabulary_examples',
  'vocabulary_import_batches',
  'vocabulary_import_rows',
  'vocabulary_sense_categories',
  'vocabulary_senses',
];

describe('database migrations (disposable schemas, real PostgreSQL)', () => {
  let database: IsolatedDatabase | undefined;
  afterEach(async () => {
    await database?.dispose();
    database = undefined;
  });

  const tables = async (source: DataSource) =>
    (
      await source.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
      )
    ).map((row: { table_name: string }) => row.table_name) as string[];

  it('applies every migration to an empty schema and creates all Phase 1 tables', async () => {
    assertInfraTestEnvironment(process.env);
    database = await createIsolatedDatabase(env());
    const executed = await database.source.runMigrations({
      transaction: 'all',
    });
    expect(executed.map((migration) => migration.name)).toEqual([
      'CreateUsersAndSessions1793700000000',
      'AdminAuthFoundation1793800000000',
      'AuditAndLoginAttempts1793800000001',
      'VocabularyCatalog1793800000002',
      'VocabularyImports1793800000003',
    ]);
    expect(await tables(database.source)).toEqual(
      expect.arrayContaining(EXPECTED_TABLES),
    );
  });

  it('is a no-op when nothing is pending', async () => {
    database = await createIsolatedDatabase(env());
    await database.source.runMigrations({ transaction: 'all' });
    expect(await database.source.runMigrations({ transaction: 'all' })).toEqual(
      [],
    );
    expect(await database.source.showMigrations()).toBe(false);
  });

  it('creates the required indexes and constraints (unique, partial, FK RESTRICT, CHECK)', async () => {
    database = await createIsolatedDatabase(env());
    await database.source.runMigrations({ transaction: 'all' });
    const indexes: Array<{ indexname: string; indexdef: string }> =
      await database.source.query(
        `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = current_schema()`,
      );
    const byName = new Map(
      indexes.map((index) => [index.indexname, index.indexdef]),
    );
    for (const name of [
      'users_normalized_email_unique',
      'users_role_idx',
      'users_status_idx',
      'users_created_at_idx',
      'vocabulary_entries_normalized_word_unique',
      'vocabulary_entries_status_idx',
      'vocabulary_entries_updated_at_idx',
      'vocabulary_senses_entry_idx',
      'vocabulary_senses_part_of_speech_idx',
      'vocabulary_senses_cefr_level_idx',
      'vocabulary_senses_normalized_meaning_idx',
      'vocabulary_categories_slug_unique',
      'vocabulary_categories_status_idx',
      'vocabulary_categories_sort_order_idx',
      'vocabulary_sense_categories_category_idx',
      'vocabulary_import_batches_status_idx',
      'vocabulary_import_batches_created_at_idx',
      'vocabulary_import_batches_created_by_idx',
      'auth_sessions_token_hash_unique',
      'auth_sessions_family_idx',
      'auth_login_attempts_account_ip_idx',
      'audit_logs_actor_idx',
    ])
      expect(byName.has(name), name).toBe(true);
    expect(byName.get('vocabulary_senses_identity_unique')).toMatch(
      /UNIQUE.*\(entry_id, part_of_speech, md5\(\(normalized_meaning_vi\)::text\)\).*WHERE \(archived_at IS NULL\)/,
    );
    expect(byName.get('vocabulary_examples_identity_unique')).toMatch(
      /UNIQUE.*WHERE \(archived_at IS NULL\)/,
    );
    const foreignKeys: Array<{
      table_name: string;
      constraint_name: string;
      delete_rule: string;
    }> = await database.source.query(
      `SELECT tc.table_name, tc.constraint_name, rc.delete_rule
         FROM information_schema.table_constraints tc
         JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name AND rc.constraint_schema = tc.constraint_schema
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = current_schema()`,
    );
    const rule = (table: string) =>
      foreignKeys
        .filter((key) => key.table_name === table)
        .map((key) => key.delete_rule);
    // Valuable content is never cascaded; only sessions and staging rows are.
    for (const table of [
      'vocabulary_senses',
      'vocabulary_examples',
      'vocabulary_sense_categories',
      'vocabulary_entries',
      'audit_logs',
    ])
      expect(
        rule(table).every(
          (value) => value === 'RESTRICT' || value === 'NO ACTION',
        ),
        table,
      ).toBe(true);
    expect(rule('auth_sessions')).toContain('CASCADE');
    expect(rule('vocabulary_import_rows')).toEqual(['CASCADE']);
  });

  it('preserves legacy boilerplate data while evolving the schema (USER→LEARNER, is_active→status)', async () => {
    database = await createIsolatedDatabase(env());
    // Phase A: the original boilerplate schema only.
    const options = database.source.options;
    const first = new DataSource({
      ...options,
      entities: [],
      migrations: [CreateUsersAndSessions1793700000000],
    } as never);
    await first.initialize();
    try {
      await first.runMigrations({ transaction: 'all' });
      const userId = randomUUID();
      const adminId = randomUUID();
      const inactiveId = randomUUID();
      const sessionId = randomUUID();
      await first.query(
        `INSERT INTO users (id, email, password_hash, display_name, role, is_active) VALUES
           ($1, 'old.user@example.test', 'hash-1', 'Old User', 'USER', true),
           ($2, 'old.admin@example.test', 'hash-2', 'Old Admin', 'ADMIN', true),
           ($3, 'old.inactive@example.test', 'hash-3', 'Old Inactive', 'USER', false)`,
        [userId, adminId, inactiveId],
      );
      await first.query(
        `INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, 'aa', now() + interval '1 day')`,
        [sessionId, adminId],
      );
    } finally {
      await first.destroy();
    }
    // Phase B: every newer migration on top of existing rows.
    await database.source.runMigrations({ transaction: 'all' });
    const users: Array<Record<string, unknown>> = await database.source.query(
      `SELECT email, full_name, normalized_email, role, status, must_change_password, auth_version, password_hash FROM users ORDER BY email`,
    );
    expect(users).toEqual([
      expect.objectContaining({
        email: 'old.admin@example.test',
        full_name: 'Old Admin',
        normalized_email: 'old.admin@example.test',
        role: 'ADMIN',
        status: 'ACTIVE',
        must_change_password: false,
        auth_version: 0,
        password_hash: 'hash-2',
      }),
      expect.objectContaining({
        email: 'old.inactive@example.test',
        role: 'LEARNER',
        status: 'INACTIVE',
      }),
      expect.objectContaining({
        email: 'old.user@example.test',
        role: 'LEARNER',
        status: 'ACTIVE',
      }),
    ]);
    const sessions: Array<{
      revoked_at: Date | null;
      family_id: string;
      id: string;
    }> = await database.source.query(
      'SELECT id, revoked_at, family_id FROM auth_sessions',
    );
    // Old JWT-style refresh sessions cannot be used with opaque tokens, so they are revoked.
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.revoked_at).not.toBeNull();
    expect(sessions[0]!.family_id).toBe(sessions[0]!.id);
    await expect(
      database.source.query(
        `INSERT INTO users (id, full_name, email, normalized_email, role) VALUES ($1, 'Dup', 'OLD.USER@example.test', 'old.user@example.test', 'LEARNER')`,
        [randomUUID()],
      ),
    ).rejects.toMatchObject({ constraint: 'users_normalized_email_unique' });
  });

  it('reverts cleanly on a disposable schema and can be re-applied', async () => {
    database = await createIsolatedDatabase(env());
    await database.source.runMigrations({ transaction: 'all' });
    for (let index = 0; index < 5; index += 1)
      await database.source.undoLastMigration({ transaction: 'all' });
    const remaining = await tables(database.source);
    // Only the migrations bookkeeping table remains after a full revert.
    expect(remaining.filter((name) => name !== 'migrations')).toEqual([]);
    expect(
      await database.source.runMigrations({ transaction: 'all' }),
    ).toHaveLength(5);
    expect(await tables(database.source)).toEqual(
      expect.arrayContaining(EXPECTED_TABLES),
    );
  });

  it('reverting only the user migration restores the boilerplate columns and keeps rows', async () => {
    database = await createIsolatedDatabase(env());
    await database.source.runMigrations({ transaction: 'all' });
    const id = randomUUID();
    await database.source.query(
      `INSERT INTO users (id, full_name, email, normalized_email, role, status, password_hash) VALUES ($1, 'Down Test', 'down@example.test', 'down@example.test', 'SUPER_ADMIN', 'INACTIVE', 'h')`,
      [id],
    );
    for (let index = 0; index < 4; index += 1)
      await database.source.undoLastMigration({ transaction: 'all' });
    const rows: Array<Record<string, unknown>> = await database.source.query(
      'SELECT display_name, role, is_active, password_hash FROM users WHERE id = $1',
      [id],
    );
    expect(rows).toEqual([
      {
        display_name: 'Down Test',
        role: 'ADMIN',
        is_active: false,
        password_hash: 'h',
      },
    ]);
  });
});
