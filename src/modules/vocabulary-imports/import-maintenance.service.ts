import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';

/** Minutes after which a batch stuck in IMPORTING (crashed process) is failed. */
export const STUCK_IMPORT_MINUTES = 15;
/** Detailed rows of finished batches are kept this long; batch summaries are kept forever. */
export const ROW_RETENTION_DAYS = 90;

/**
 * Simple PostgreSQL maintenance (no queue, no Redis): expiry, stuck-import recovery and
 * staging-row retention. Safe to run on every instance: each statement is idempotent.
 */
@Injectable()
export class ImportMaintenanceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly logger: AppLogger,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES, {
    name: 'vocabulary-import-maintenance',
    waitForCompletion: true,
  })
  async scheduled(): Promise<void> {
    try {
      const summary = await this.run();
      this.logger.log({ event: 'import_maintenance', ...summary });
    } catch {
      this.logger.warn({ event: 'import_maintenance_failed' });
    }
  }

  /** Runs a data-modifying CTE and returns how many rows it changed. */
  private async changed(
    cte: string,
    parameters: unknown[] = [],
  ): Promise<number> {
    const rows = await this.dataSource.query<Array<{ count: number }>>(
      `WITH changed AS (${cte}) SELECT count(*)::int AS count FROM changed`,
      parameters,
    );
    return rows[0]?.count ?? 0;
  }

  async run(): Promise<{
    expired: number;
    recovered: number;
    purgedRows: number;
  }> {
    const expired = await this.changed(
      `UPDATE vocabulary_import_batches SET status = 'EXPIRED', updated_at = now()
        WHERE status IN ('UPLOADED', 'MAPPED', 'VALIDATED') AND expires_at <= now()
        RETURNING id`,
    );
    const recovered = await this.changed(
      `UPDATE vocabulary_import_batches
          SET status = 'FAILED', completed_at = now(), updated_at = now(),
              result = jsonb_build_object(
                'batchId', id, 'fileName', file_name, 'status', 'FAILED', 'totalRows', total_rows,
                'importedRows', 0, 'failedRows', total_rows, 'skippedRows', 0,
                'createdEntries', 0, 'createdSenses', 0, 'createdExamples', 0,
                'failureSummary', 'Quá trình nhập bị gián đoạn. Không có dữ liệu nào được thay đổi.')
        WHERE status = 'IMPORTING' AND started_at < now() - make_interval(mins => $1)
        RETURNING id`,
      [STUCK_IMPORT_MINUTES],
    );
    const purgedRows = await this.changed(
      `DELETE FROM vocabulary_import_rows r
        USING vocabulary_import_batches b
        WHERE r.batch_id = b.id
          AND ((b.status = 'EXPIRED' AND b.expires_at < now() - interval '1 day')
            OR (b.status IN ('COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED')
                AND b.completed_at < now() - make_interval(days => $1)))
        RETURNING r.id`,
      [ROW_RETENTION_DAYS],
    );
    return { expired, recovered, purgedRows };
  }
}
