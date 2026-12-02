import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { Env } from '../../src/config/env.schema.js';
import { databaseOptions } from '../../src/database/database.options.js';
import { assertInfraTestEnvironment } from './infra-safety.js';

export interface IsolatedDatabase {
  source: DataSource;
  dispose(): Promise<void>;
}

/** Each suite owns one new schema; no shared tables, resets or database drops. */
export async function createIsolatedDatabase(
  env: Env,
): Promise<IsolatedDatabase> {
  assertInfraTestEnvironment(process.env);
  const schema = `suite_${randomUUID().replaceAll('-', '')}`;
  const options = databaseOptions(env);
  if (options.type !== 'postgres') throw new Error('PostgreSQL is required');
  const control = new DataSource({ ...options, entities: [], migrations: [] });
  await control.initialize();
  let schemaCreated = false;
  const source = new DataSource({
    ...options,
    schema,
    extra: { ...options.extra, options: `-c search_path=${schema}` },
  });
  const dispose = async (): Promise<void> => {
    try {
      if (source.isInitialized) await source.destroy();
    } finally {
      try {
        // The only identifier interpolated here was generated locally above.
        if (schemaCreated)
          await control.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await control.destroy();
      }
    }
  };
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    await source.initialize();
    return { source, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}
