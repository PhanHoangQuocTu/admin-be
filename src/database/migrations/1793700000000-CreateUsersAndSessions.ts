import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersAndSessions1793700000000 implements MigrationInterface {
  name = 'CreateUsersAndSessions1793700000000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE users (
      id uuid PRIMARY KEY,
      email varchar(254) NOT NULL,
      password_hash varchar(255) NOT NULL,
      display_name varchar(100) NOT NULL,
      role varchar(10) NOT NULL DEFAULT 'USER',
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT users_email_unique UNIQUE (email),
      CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email))),
      CONSTRAINT users_role_valid CHECK (role IN ('USER', 'ADMIN'))
    )`);
    await queryRunner.query(`CREATE TABLE auth_sessions (
      id uuid PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash varchar(64) NOT NULL,
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(
      'CREATE INDEX auth_sessions_user_idx ON auth_sessions(user_id)',
    );
    await queryRunner.query(
      'CREATE INDEX auth_sessions_expiry_idx ON auth_sessions(expires_at)',
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE auth_sessions');
    await queryRunner.query('DROP TABLE users');
  }
}
