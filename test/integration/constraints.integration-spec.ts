import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { parseEnvironment } from '../../src/config/env.validation.js';
import { testEnvironment } from '../fixtures/environment.js';
import { assertInfraTestEnvironment } from '../setup/infra-safety.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../setup/isolated-database.js';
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
});
