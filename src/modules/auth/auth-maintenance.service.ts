import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';
import { LoginThrottleService } from './login-throttle.service.js';

/** Login attempts only matter inside the throttle window; keep a week for forensics. */
export const LOGIN_ATTEMPT_RETENTION_DAYS = 7;
/** Successful logins mark a device as known for the account-cap exemption. */
export const KNOWN_DEVICE_RETENTION_DAYS = 45;
/** Whole session families are removed this long after their last activity/expiry. */
export const SESSION_RETENTION_DAYS = 30;

/** Keeps the PostgreSQL-backed security tables bounded (no Redis, no queue). */
@Injectable()
export class AuthMaintenanceService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly throttle: LoginThrottleService,
    private readonly logger: AppLogger,
  ) {}

  @Cron('0 30 3 * * *', {
    name: 'auth-maintenance',
    timeZone: 'UTC',
    waitForCompletion: true,
  })
  async scheduled(): Promise<void> {
    try {
      this.logger.log({ event: 'auth_maintenance', ...(await this.run()) });
    } catch {
      this.logger.warn({ event: 'auth_maintenance_failed' });
    }
  }

  async run(): Promise<{ purgedAttempts: number; purgedSessions: number }> {
    const purgedAttempts = await this.throttle.purge(
      LOGIN_ATTEMPT_RETENTION_DAYS,
      KNOWN_DEVICE_RETENTION_DAYS,
    );
    // Deleting a family in one statement keeps the self-referencing rotation FK valid.
    const rows = await this.dataSource.query<Array<{ count: number }>>(
      `WITH old_families AS (
         SELECT family_id FROM auth_sessions
          GROUP BY family_id
         HAVING max(GREATEST(expires_at, COALESCE(revoked_at, expires_at)))
                < now() - make_interval(days => $1)
       ), removed AS (
         DELETE FROM auth_sessions WHERE family_id IN (SELECT family_id FROM old_families)
         RETURNING id
       ) SELECT count(*)::int AS count FROM removed`,
      [SESSION_RETENTION_DAYS],
    );
    return { purgedAttempts, purgedSessions: rows[0]?.count ?? 0 };
  }
}
