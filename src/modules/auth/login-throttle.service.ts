import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AppException } from '../../common/http/app-exception.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import { LoginAttempt } from '../../database/entities/login-attempt.entity.js';

interface WindowRow {
  pair_count: string;
  pair_retry: number | null;
  ip_count: string;
  ip_retry: number | null;
  account_count: string;
  account_retry: number | null;
}

/** A pair (account, IP) that logged in successfully this recently is never account-capped. */
const KNOWN_DEVICE_DAYS = 30;

/**
 * Durable (PostgreSQL) login brute-force protection that works across app instances.
 * Three scopes inside one sliding window: failures per (account, IP), per IP and per
 * account. The attempt is RESERVED (counted) atomically before the password is verified,
 * under advisory locks, so parallel guesses cannot all pass a stale check. The per-account
 * cap is much higher than the pair cap and never blocks a pair that logged in successfully
 * recently, so an attacker cannot lock a legitimate admin out of their usual device; all
 * blocks expire with the window.
 */
@Injectable()
export class LoginThrottleService {
  constructor(
    private readonly config: RuntimeConfig,
    @InjectRepository(LoginAttempt)
    private readonly attempts: Repository<LoginAttempt>,
  ) {}

  private async assertWithin(
    manager: EntityManager,
    key: string,
    ip: string,
  ): Promise<void> {
    const env = this.config.env;
    const windowSeconds = env.AUTH_LOGIN_WINDOW_SECONDS;
    const rows: WindowRow[] = await manager.query(
      `SELECT
         count(*) FILTER (WHERE normalized_email = $1 AND ip_address = $2) AS pair_count,
         EXTRACT(EPOCH FROM (min(created_at) FILTER (WHERE normalized_email = $1 AND ip_address = $2) + make_interval(secs => $3) - now()))::float8 AS pair_retry,
         count(*) FILTER (WHERE ip_address = $2) AS ip_count,
         EXTRACT(EPOCH FROM (min(created_at) FILTER (WHERE ip_address = $2) + make_interval(secs => $3) - now()))::float8 AS ip_retry,
         count(*) FILTER (WHERE normalized_email = $1) AS account_count,
         EXTRACT(EPOCH FROM (min(created_at) FILTER (WHERE normalized_email = $1) + make_interval(secs => $3) - now()))::float8 AS account_retry
       FROM auth_login_attempts
       WHERE succeeded = false AND created_at > now() - make_interval(secs => $3)
         AND (normalized_email = $1 OR ip_address = $2)`,
      [key, ip, windowSeconds],
    );
    const row = rows[0];
    if (!row) return;
    const retries: number[] = [];
    const pairBlocked =
      Number(row.pair_count) >= env.AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT_IP;
    const ipBlocked =
      Number(row.ip_count) >= env.AUTH_LOGIN_MAX_FAILURES_PER_IP;
    let accountBlocked =
      Number(row.account_count) >= env.AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT;
    if (accountBlocked && !pairBlocked && !ipBlocked) {
      // Distributed guessing must not shut the owner out of their own known device.
      const known: unknown[] = await manager.query(
        `SELECT 1 FROM auth_login_attempts
          WHERE normalized_email = $1 AND ip_address = $2 AND succeeded = true
            AND created_at > now() - make_interval(days => $3) LIMIT 1`,
        [key, ip, KNOWN_DEVICE_DAYS],
      );
      if (known.length > 0) accountBlocked = false;
    }
    if (pairBlocked) retries.push(row.pair_retry ?? windowSeconds);
    if (ipBlocked) retries.push(row.ip_retry ?? windowSeconds);
    if (accountBlocked) retries.push(row.account_retry ?? windowSeconds);
    if (retries.length === 0) return;
    const retryAfter = Math.max(1, Math.ceil(Math.max(...retries)));
    throw new AppException('AUTH_TOO_MANY_ATTEMPTS', {
      headers: { 'Retry-After': String(retryAfter) },
    });
  }

  /**
   * Counts a pending attempt BEFORE password verification. The caller releases it when the
   * credential turns out correct (or must keep it as a recorded failure). `key` is the
   * normalized email for logins, or a user-scoped key for other credential checks.
   */
  async reserve(key: string, ip: string): Promise<string> {
    const id = randomUUID();
    const normalized = key.slice(0, 254);
    await this.attempts.manager.transaction(async (manager) => {
      // Fixed lock order (IP, then key): serializes concurrent guesses per IP and per account.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `ip:${ip}`,
      ]);
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `key:${normalized}`,
      ]);
      await this.assertWithin(manager, normalized, ip);
      await manager.insert(LoginAttempt, {
        id,
        normalizedEmail: normalized,
        ipAddress: ip,
        succeeded: false,
      });
    });
    return id;
  }

  /** The credential was correct after all (e.g. inactive account): do not count it as a guess. */
  async release(reservationId: string): Promise<void> {
    await this.attempts.delete({ id: reservationId });
  }

  /** A correct login clears that (account, IP) pair's failures so honest users recover. */
  async recordSuccess(normalizedEmail: string, ip: string): Promise<void> {
    await this.attempts.delete({
      normalizedEmail,
      ipAddress: ip,
      succeeded: false,
    });
    await this.attempts.insert({
      id: randomUUID(),
      normalizedEmail,
      ipAddress: ip,
      succeeded: true,
    });
  }

  /** Failed attempts are only useful inside the window; successes mark known devices longer. */
  async purge(failureDays: number, successDays: number): Promise<number> {
    const result = await this.attempts
      .createQueryBuilder()
      .delete()
      .where(
        `(succeeded = false AND created_at < now() - make_interval(days => :failureDays))
         OR (succeeded = true AND created_at < now() - make_interval(days => :successDays))`,
        { failureDays, successDays },
      )
      .execute();
    return result.affected ?? 0;
  }
}
