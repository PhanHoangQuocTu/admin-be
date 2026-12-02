import type { DataSource } from 'typeorm';
import { Role } from '../../database/entities/enums.js';
import { AuditAction } from '../audit/audit.service.js';

export type TrackingWindow = 30 | 60;
const TIME_ZONE = 'Asia/Bangkok';

type Bucket = { startedAt: string; count: number };
type NewUsers = { date: string; count: number };
type Login = {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  signedInAt: string;
};

interface TrackingRow {
  as_of: Date;
  unique_users: number;
  buckets: Bucket[];
  new_users: NewUsers[];
  recent: Login[];
}

/** Uses the role at the time of the event and one database clock for the report. */
export async function readUserTracking(
  source: DataSource,
  windowMinutes: TrackingWindow,
) {
  const [row] = await source.query<TrackingRow[]>(
    `WITH clock AS (
       SELECT statement_timestamp() AS as_of
     ), bounds AS (
       SELECT as_of, as_of - make_interval(mins => $1::int) AS start_at,
              (as_of AT TIME ZONE $2)::date AS local_day
         FROM clock
     ), logins AS (
       SELECT a.id, a.actor_id, a.created_at
         FROM audit_logs a CROSS JOIN bounds b
        WHERE a.action = $3 AND a.target_type = 'USER'
          AND a.metadata->>'actorRole' = $4 AND a.actor_id IS NOT NULL
          AND a.created_at >= b.start_at AND a.created_at < b.as_of
     ), login_counts AS (
       SELECT date_bin(interval '5 minutes', l.created_at, b.start_at) AS start_at,
              count(DISTINCT l.actor_id)::int AS count
         FROM logins l CROSS JOIN bounds b
        GROUP BY 1
     ), daily_counts AS (
       SELECT (u.created_at AT TIME ZONE $2)::date AS day, count(*)::int AS count
         FROM users u CROSS JOIN bounds b
         LEFT JOIN LATERAL (
           SELECT a.after_value->>'role' AS role
             FROM audit_logs a
            WHERE a.action = $5 AND a.target_type = 'USER' AND a.target_id = u.id::text
            ORDER BY a.created_at, a.id LIMIT 1
         ) creation ON true
        WHERE u.created_at >= ((b.local_day - 6)::timestamp AT TIME ZONE $2)
          AND u.created_at < b.as_of AND coalesce(creation.role, u.role) = $4
        GROUP BY 1
     ), recent AS (
       SELECT l.id, l.created_at, u.id AS user_id, u.full_name, u.email
         FROM logins l
         JOIN users u ON u.id = l.actor_id AND u.role = $4
        ORDER BY l.created_at DESC, l.id DESC LIMIT 20
     )
     SELECT b.as_of,
            (SELECT count(DISTINCT actor_id)::int FROM logins) AS unique_users,
            (SELECT jsonb_agg(jsonb_build_object(
                      'startedAt', slot.start_at, 'count', coalesce(c.count, 0)) ORDER BY slot.start_at)
               FROM generate_series(b.start_at, b.as_of - interval '5 minutes', interval '5 minutes') slot(start_at)
               LEFT JOIN login_counts c USING (start_at)) AS buckets,
            (SELECT jsonb_agg(jsonb_build_object(
                      'date', to_char(b.local_day - days.ago, 'YYYY-MM-DD'), 'count', coalesce(c.count, 0))
                      ORDER BY days.ago DESC)
               FROM generate_series(6, 0, -1) days(ago)
               LEFT JOIN daily_counts c ON c.day = b.local_day - days.ago) AS new_users,
            (SELECT coalesce(jsonb_agg(jsonb_build_object(
                      'id', id, 'userId', user_id, 'fullName', full_name, 'email', email, 'signedInAt', created_at)
                      ORDER BY created_at DESC, id DESC), '[]'::jsonb) FROM recent) AS recent
       FROM bounds b`,
    [
      windowMinutes,
      TIME_ZONE,
      AuditAction.LOGIN_SUCCESS,
      Role.LEARNER,
      AuditAction.USER_CREATED,
    ],
  );

  if (!row) throw new Error('User tracking query did not return a report');
  return {
    asOf: row.as_of.toISOString(),
    timeZone: TIME_ZONE,
    windowMinutes,
    login: {
      uniqueUsers: row.unique_users,
      buckets: row.buckets.map((point) => ({
        ...point,
        startedAt: new Date(point.startedAt).toISOString(),
      })),
      recent: row.recent.map((event) => ({
        ...event,
        signedInAt: new Date(event.signedInAt).toISOString(),
      })),
    },
    newUsers: row.new_users,
  };
}
