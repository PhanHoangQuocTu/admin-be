import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Drops comment-only lines so disabled (commented) Redis configuration does not count. */
const active = (text: string): string =>
  text
    .split(/\r?\n/)
    .filter((line) => !/^\s*(\/\/|#)/.test(line))
    .join('\n');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory())
      return entry === 'node_modules' || entry === 'dist'
        ? []
        : sourceFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

/** Static proof that Phase 1 has no active Redis dependency anywhere (spec §4). */
describe('Redis is disabled for Phase 1', () => {
  const forbidden =
    /(from|require\()\s*['"](redis|ioredis|bullmq|bull|@nestjs\/bull|@nestjs\/bullmq|@keyv\/redis|cache-manager-redis[\w-]*)['"]/;

  it('has no active Redis/queue import in src or test', () => {
    const offenders = [...sourceFiles('src'), ...sourceFiles('test')].filter(
      (file) =>
        !file.endsWith('redis-disabled.spec.ts') &&
        forbidden.test(active(readFileSync(file, 'utf8'))),
    );
    expect(offenders).toEqual([]);
  });

  it('keeps the CacheService provider out of the infrastructure module', () => {
    const module = active(
      readFileSync('src/infrastructure/infrastructure.module.ts', 'utf8'),
    );
    expect(module).not.toMatch(/CacheService/);
  });

  it('declares no active REDIS_* variable in env.schema, .env.example, compose or CI', () => {
    for (const file of [
      'src/config/env.schema.ts',
      '.env.example',
      'compose.yaml',
      '.github/workflows/ci.yml',
    ]) {
      if (!existsSync(file)) continue;
      expect(active(readFileSync(file, 'utf8')), file).not.toMatch(
        /REDIS_|\bredis:|redis-server|image:\s*redis/,
      );
    }
  });

  it('preserves the disabled Redis configuration as comments for a later phase', () => {
    expect(readFileSync('.env.example', 'utf8')).toMatch(/^# REDIS_HOST=/m);
    expect(readFileSync('src/config/env.schema.ts', 'utf8')).toMatch(
      /\/\/ REDIS_HOST:/,
    );
    expect(readFileSync('compose.yaml', 'utf8')).toMatch(/# redis:/);
  });
});
