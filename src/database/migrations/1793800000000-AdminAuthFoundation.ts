import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Evolves the boilerplate users/sessions tables for admin auth (spec §9-10).
 * Existing rows are preserved: USER → LEARNER, is_active → status, old sessions revoked
 * (their refresh tokens were JWTs and cannot be used with the opaque-token scheme).
 */
export class AdminAuthFoundation1793800000000 implements MigrationInterface {
  name = 'AdminAuthFoundation1793800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const sql = (statement: string) => queryRunner.query(statement);
    await sql('ALTER TABLE users DROP CONSTRAINT users_email_normalized');
    await sql('ALTER TABLE users DROP CONSTRAINT users_role_valid');
    await sql('ALTER TABLE users DROP CONSTRAINT users_email_unique');
    await sql('ALTER TABLE users RENAME COLUMN display_name TO full_name');
    await sql('ALTER TABLE users ALTER COLUMN full_name TYPE varchar(150)');
    await sql('ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL');
    await sql('ALTER TABLE users ADD COLUMN normalized_email varchar(254)');
    await sql('UPDATE users SET normalized_email = lower(btrim(email))');
    await sql('ALTER TABLE users ALTER COLUMN normalized_email SET NOT NULL');
    await sql(
      `ALTER TABLE users ADD COLUMN status varchar(10) NOT NULL DEFAULT 'ACTIVE'`,
    );
    await sql(
      `UPDATE users SET status = CASE WHEN is_active THEN 'ACTIVE' ELSE 'INACTIVE' END`,
    );
    await sql('ALTER TABLE users DROP COLUMN is_active');
    await sql('ALTER TABLE users ALTER COLUMN role TYPE varchar(20)');
    await sql(`UPDATE users SET role = 'LEARNER' WHERE role = 'USER'`);
    await sql(`ALTER TABLE users ALTER COLUMN role SET DEFAULT 'LEARNER'`);
    await sql(
      'ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false',
    );
    await sql(
      'ALTER TABLE users ADD COLUMN auth_version integer NOT NULL DEFAULT 0',
    );
    await sql('ALTER TABLE users ADD COLUMN last_login_at timestamptz NULL');
    await sql('ALTER TABLE users ADD COLUMN last_active_at timestamptz NULL');
    await sql('ALTER TABLE users ADD COLUMN archived_at timestamptz NULL');
    await sql(
      'ALTER TABLE users ADD COLUMN created_by uuid NULL REFERENCES users(id)',
    );
    await sql(
      'ALTER TABLE users ADD COLUMN updated_by uuid NULL REFERENCES users(id)',
    );
    await sql(
      'ALTER TABLE users ADD CONSTRAINT users_normalized_email_unique UNIQUE (normalized_email)',
    );
    await sql(
      'ALTER TABLE users ADD CONSTRAINT users_normalized_email_lower CHECK (normalized_email = lower(btrim(normalized_email)))',
    );
    await sql(
      `ALTER TABLE users ADD CONSTRAINT users_role_valid CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'LEARNER'))`,
    );
    await sql(
      `ALTER TABLE users ADD CONSTRAINT users_status_valid CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'))`,
    );
    await sql(
      `ALTER TABLE users ADD CONSTRAINT users_archived_consistent CHECK ((status = 'ARCHIVED') = (archived_at IS NOT NULL))`,
    );
    await sql('CREATE INDEX users_role_idx ON users(role)');
    await sql('CREATE INDEX users_status_idx ON users(status)');
    await sql('CREATE INDEX users_created_at_idx ON users(created_at)');

    await sql(
      'UPDATE auth_sessions SET revoked_at = now() WHERE revoked_at IS NULL',
    );
    await sql('ALTER TABLE auth_sessions ADD COLUMN family_id uuid');
    await sql('UPDATE auth_sessions SET family_id = id');
    await sql('ALTER TABLE auth_sessions ALTER COLUMN family_id SET NOT NULL');
    await sql(
      'ALTER TABLE auth_sessions ADD COLUMN replaced_by_session_id uuid NULL REFERENCES auth_sessions(id)',
    );
    await sql(
      'ALTER TABLE auth_sessions ADD COLUMN last_used_at timestamptz NULL',
    );
    await sql(
      'ALTER TABLE auth_sessions ADD COLUMN ip_address varchar(64) NULL',
    );
    await sql(
      'ALTER TABLE auth_sessions ADD COLUMN user_agent varchar(512) NULL',
    );
    await sql(
      'ALTER TABLE auth_sessions ADD CONSTRAINT auth_sessions_token_hash_unique UNIQUE (token_hash)',
    );
    await sql(
      'CREATE INDEX auth_sessions_family_idx ON auth_sessions(family_id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const sql = (statement: string) => queryRunner.query(statement);
    await sql('DROP INDEX auth_sessions_family_idx');
    await sql(
      'ALTER TABLE auth_sessions DROP CONSTRAINT auth_sessions_token_hash_unique',
    );
    for (const column of [
      'user_agent',
      'ip_address',
      'last_used_at',
      'replaced_by_session_id',
      'family_id',
    ])
      await sql(`ALTER TABLE auth_sessions DROP COLUMN ${column}`);
    await sql('DROP INDEX users_created_at_idx');
    await sql('DROP INDEX users_status_idx');
    await sql('DROP INDEX users_role_idx');
    await sql('ALTER TABLE users DROP CONSTRAINT users_archived_consistent');
    await sql('ALTER TABLE users DROP CONSTRAINT users_status_valid');
    await sql('ALTER TABLE users DROP CONSTRAINT users_role_valid');
    await sql('ALTER TABLE users DROP CONSTRAINT users_normalized_email_lower');
    await sql(
      'ALTER TABLE users DROP CONSTRAINT users_normalized_email_unique',
    );
    for (const column of [
      'updated_by',
      'created_by',
      'archived_at',
      'last_active_at',
      'last_login_at',
      'auth_version',
      'must_change_password',
    ])
      await sql(`ALTER TABLE users DROP COLUMN ${column}`);
    await sql(`UPDATE users SET role = 'USER' WHERE role = 'LEARNER'`);
    await sql(`UPDATE users SET role = 'ADMIN' WHERE role = 'SUPER_ADMIN'`);
    await sql(`ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER'`);
    await sql('ALTER TABLE users ALTER COLUMN role TYPE varchar(10)');
    await sql(
      'ALTER TABLE users ADD COLUMN is_active boolean NOT NULL DEFAULT true',
    );
    await sql(`UPDATE users SET is_active = (status = 'ACTIVE')`);
    await sql('ALTER TABLE users DROP COLUMN status');
    await sql('ALTER TABLE users DROP COLUMN normalized_email');
    await sql(
      `UPDATE users SET password_hash = '' WHERE password_hash IS NULL`,
    );
    await sql('ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL');
    await sql('ALTER TABLE users ALTER COLUMN full_name TYPE varchar(100)');
    await sql('ALTER TABLE users RENAME COLUMN full_name TO display_name');
    await sql(
      'ALTER TABLE users ADD CONSTRAINT users_email_unique UNIQUE (email)',
    );
    await sql(
      `ALTER TABLE users ADD CONSTRAINT users_role_valid CHECK (role IN ('USER', 'ADMIN'))`,
    );
    await sql(
      'ALTER TABLE users ADD CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email)))',
    );
  }
}
