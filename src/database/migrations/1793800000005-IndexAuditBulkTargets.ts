import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IndexAuditBulkTargets1793800000005 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX audit_logs_bulk_ids_idx ON audit_logs
      USING gin ((metadata->'updatedIds') jsonb_path_ops)
      WHERE target_type = 'USER' AND action = 'USER_STATUS_CHANGED'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX audit_logs_bulk_ids_idx');
  }
}
