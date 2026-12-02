import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AuditAndLoginAttempts1793800000001 implements MigrationInterface {
  name = 'AuditAndLoginAttempts1793800000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE audit_logs (
      id uuid PRIMARY KEY,
      actor_id uuid NULL REFERENCES users(id),
      action varchar(64) NOT NULL,
      target_type varchar(64) NOT NULL,
      target_id varchar(64) NULL,
      request_id varchar(64) NULL,
      ip_address varchar(64) NULL,
      user_agent varchar(512) NULL,
      metadata jsonb NULL,
      before_value jsonb NULL,
      after_value jsonb NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(
      'CREATE INDEX audit_logs_created_idx ON audit_logs(created_at)',
    );
    await queryRunner.query(
      'CREATE INDEX audit_logs_actor_idx ON audit_logs(actor_id, created_at)',
    );
    await queryRunner.query(
      'CREATE INDEX audit_logs_target_idx ON audit_logs(target_type, target_id)',
    );
    await queryRunner.query(
      'CREATE INDEX audit_logs_action_idx ON audit_logs(action)',
    );
    await queryRunner.query(`CREATE TABLE auth_login_attempts (
      id uuid PRIMARY KEY,
      normalized_email varchar(254) NOT NULL,
      ip_address varchar(64) NOT NULL,
      succeeded boolean NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(
      'CREATE INDEX auth_login_attempts_account_ip_idx ON auth_login_attempts(normalized_email, ip_address, created_at)',
    );
    await queryRunner.query(
      'CREATE INDEX auth_login_attempts_ip_idx ON auth_login_attempts(ip_address, created_at)',
    );
    await queryRunner.query(
      'CREATE INDEX auth_login_attempts_created_idx ON auth_login_attempts(created_at)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE auth_login_attempts');
    await queryRunner.query('DROP TABLE audit_logs');
  }
}
