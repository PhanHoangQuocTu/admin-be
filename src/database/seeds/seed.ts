import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnvironment } from '../../config/env.validation.js';
import { databaseOptions } from '../database.options.js';
import { seedBootstrapAdmin, SeedRefusedError } from './seed-admin.js';
import { seedCategories } from './seed-categories.js';
import { seedDevFixtures } from './seed-dev-fixtures.js';

/**
 * Seed CLI (runs from dist, outside Nest; reuses the config parser and DB options).
 *   all        categories + bootstrap admin (admin only when allowed by environment)
 *   admin      bootstrap SUPER_ADMIN
 *   categories default topic categories
 *   dev        optional sample learners/vocabulary (never in production)
 */
const TARGETS = ['all', 'admin', 'categories', 'dev'] as const;
type Target = (typeof TARGETS)[number];

const log = (message: string): void => {
  process.stdout.write(`[seed] ${message}\n`);
};

async function run(target: Target): Promise<void> {
  const env = loadEnvironment();
  const source = new DataSource(databaseOptions(env));
  await source.initialize();
  try {
    if (target === 'categories' || target === 'all')
      await seedCategories(source, log);
    if (target === 'admin') await seedBootstrapAdmin(source, env, log);
    if (target === 'all') {
      // `all` is also the production-safe default: admin is created only when its
      // credential policy is satisfied, otherwise it is skipped with an explanation.
      const canSeedAdmin =
        env.NODE_ENV === 'production'
          ? env.BOOTSTRAP_ADMIN_PASSWORD !== undefined
          : env.ENABLE_DEV_SEED;
      if (canSeedAdmin) await seedBootstrapAdmin(source, env, log);
      else log('Bootstrap admin skipped (no permitted credential configured).');
    }
    if (target === 'dev') {
      if (env.NODE_ENV === 'production' || !env.ENABLE_DEV_SEED)
        throw new SeedRefusedError(
          'Development fixtures require NODE_ENV != production and ENABLE_DEV_SEED=true.',
        );
      await seedCategories(source, log);
      await seedBootstrapAdmin(source, env, log);
      await seedDevFixtures(source, log);
    }
  } finally {
    await source.destroy();
  }
}

const target = (process.argv[2] ?? 'all') as Target;
if (!TARGETS.includes(target)) {
  process.stderr.write(
    `Unknown seed target. Use one of: ${TARGETS.join(', ')}\n`,
  );
  process.exitCode = 2;
} else {
  try {
    await run(target);
  } catch (error) {
    // Never print the error object: it could embed connection details.
    process.stderr.write(
      `[seed] failed: ${error instanceof SeedRefusedError ? error.message : 'see configuration and database availability'}\n`,
    );
    process.exitCode = 1;
  }
}
