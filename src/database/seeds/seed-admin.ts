import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { normalizeEmail } from '../../common/text/normalize.js';
import {
  DEFAULT_DEV_ADMIN_PASSWORD,
  type Env,
} from '../../config/env.schema.js';
import { checkPasswordStrength } from '../../modules/auth/password-policy.js';
import { hashPassword } from '../../modules/auth/password.service.js';
import { RecordStatus, Role } from '../entities/enums.js';
import { User } from '../entities/user.entity.js';

export type SeedOutcome = 'created' | 'exists' | 'skipped';

export class SeedRefusedError extends Error {}

/** Which credential (if any) the bootstrap admin may use in this environment. */
export function resolveBootstrapPassword(env: Env): string | null {
  if (env.NODE_ENV === 'production') {
    // zod already rejects ENABLE_DEV_SEED and weak/default passwords in production.
    if (env.BOOTSTRAP_ADMIN_PASSWORD === undefined)
      throw new SeedRefusedError(
        'Production bootstrap requires an explicit strong BOOTSTRAP_ADMIN_PASSWORD.',
      );
    const weakness = checkPasswordStrength(env.BOOTSTRAP_ADMIN_PASSWORD, {
      email: env.BOOTSTRAP_ADMIN_EMAIL,
      fullName: env.BOOTSTRAP_ADMIN_FULL_NAME,
    });
    if (weakness)
      throw new SeedRefusedError(
        'BOOTSTRAP_ADMIN_PASSWORD does not meet the administrator password policy.',
      );
    return env.BOOTSTRAP_ADMIN_PASSWORD;
  }
  if (!env.ENABLE_DEV_SEED) return null;
  return env.BOOTSTRAP_ADMIN_PASSWORD ?? DEFAULT_DEV_ADMIN_PASSWORD;
}

/**
 * Idempotent SUPER_ADMIN bootstrap. An existing account is never touched: its password,
 * role and status (including a deliberate deactivation) survive every re-run.
 * The password is hashed immediately and never logged.
 */
export async function seedBootstrapAdmin(
  source: DataSource,
  env: Env,
  log: (message: string) => void = () => undefined,
): Promise<SeedOutcome> {
  const password = resolveBootstrapPassword(env);
  if (password === null) {
    log('Bootstrap admin skipped: ENABLE_DEV_SEED is not true.');
    return 'skipped';
  }
  const email = normalizeEmail(env.BOOTSTRAP_ADMIN_EMAIL);
  const existing = await source
    .getRepository(User)
    .existsBy({ normalizedEmail: email });
  if (existing) {
    log('Bootstrap admin already exists; nothing changed.');
    return 'exists';
  }
  const passwordHash = await hashPassword(password);
  // ON CONFLICT keeps concurrent seed runs from creating duplicates or failing.
  const result = await source
    .createQueryBuilder()
    .insert()
    .into(User)
    .values({
      id: randomUUID(),
      fullName: env.BOOTSTRAP_ADMIN_FULL_NAME,
      email,
      normalizedEmail: email,
      passwordHash,
      role: Role.SUPER_ADMIN,
      status: RecordStatus.ACTIVE,
      mustChangePassword: true,
      authVersion: 0,
    })
    .orIgnore()
    .returning('id')
    .execute();
  const created = (result.raw as unknown[]).length > 0;
  log(
    created
      ? 'Bootstrap admin created (name and password setup required at first login).'
      : 'Bootstrap admin already exists; nothing changed.',
  );
  return created ? 'created' : 'exists';
}
