import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { envSchema, type Env } from './env.schema.js';

export function parseEnvironment(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse({
    ...raw,
    APP_PORT: raw.APP_PORT ?? raw.PORT,
  });
  if (!result.success) {
    // Report keys only: validator messages can contain supplied secret values.
    const keys = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
    ];
    throw new Error(`Invalid environment configuration: ${keys.join(', ')}`);
  }
  return result.data;
}

export function loadEnvironment(): Env {
  const file = existsSync('.env') ? parse(readFileSync('.env')) : {};
  return parseEnvironment({ ...file, ...process.env });
}
