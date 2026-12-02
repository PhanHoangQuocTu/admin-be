import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { readUserTracking, type TrackingWindow } from './user-tracking.js';

interface OverviewRow {
  total_users: string;
  active_users: string;
  inactive_users: string;
}

const count = (value: string | number | null | undefined): number =>
  Number(value ?? 0);

/**
 * Aggregate-only read model: every figure is computed in SQL, nothing is loaded into
 * memory. Account totals exclude administrators and archived records.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly dataSource: DataSource) {}

  userTracking(windowMinutes: TrackingWindow) {
    return readUserTracking(this.dataSource, windowMinutes);
  }

  async overview() {
    const [row] = await this.dataSource.query<OverviewRow[]>(
      `SELECT
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status <> 'ARCHIVED') AS total_users,
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status = 'ACTIVE') AS active_users,
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status = 'INACTIVE') AS inactive_users`,
    );
    return {
      totalUsers: count(row?.total_users),
      activeUsers: count(row?.active_users),
      inactiveUsers: count(row?.inactive_users),
    };
  }

  recentUsers(limit: number) {
    return this.dataSource
      .query<
        Array<{
          id: string;
          full_name: string;
          email: string;
          status: string;
          created_at: Date;
        }>
      >(
        `SELECT id, full_name, email, status, created_at
           FROM users
          WHERE role = 'LEARNER' AND status <> 'ARCHIVED'
          ORDER BY created_at DESC, id ASC
          LIMIT $1`,
        [limit],
      )
      .then((rows) =>
        rows.map((row) => ({
          id: row.id,
          fullName: row.full_name,
          email: row.email,
          status: row.status,
          createdAt: row.created_at,
        })),
      );
  }
}
