import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadEnvironment } from '../../config/env.validation.js';
import { databaseOptions } from '../database.options.js';
import { seedBootstrapAdmin, SeedRefusedError } from './seed-admin.js';

async function run(): Promise<void> {
  const env = loadEnvironment();
  const source = new DataSource(databaseOptions(env));
  await source.initialize();
  try {
    await seedBootstrapAdmin(source, env, (message) => {
      process.stdout.write(`[seed] ${message}\n`);
    });
  } finally {
    await source.destroy();
  }
}

const target = process.argv[2] ?? 'admin';
if (target !== 'admin' && target !== 'all') {
  process.stderr.write('Unknown seed target. Use admin.\n');
  process.exitCode = 2;
} else {
  try {
    await run();
  } catch (error) {
    // Never print the error object: it could embed connection details.
    process.stderr.write(
      `[seed] failed: ${error instanceof SeedRefusedError ? error.message : 'see configuration and database availability'}\n`,
    );
    process.exitCode = 1;
  }
}
