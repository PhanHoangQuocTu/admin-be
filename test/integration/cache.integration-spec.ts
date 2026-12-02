// Redis integration is disabled for Phase 1 (see docs/engineering/DECISIONS.md ADR-006).
// Re-enable only when a later phase needs distributed caching, messaging or queues:
// uncomment this file, re-add CacheService to InfrastructureModule and restore REDIS_* in env.schema.ts.
//
// import { randomUUID } from 'node:crypto';
// import { setTimeout as delay } from 'node:timers/promises';
// import { createClient } from 'redis';
// import { parseEnvironment } from '../../src/config/env.validation.js';
// import { RuntimeConfig } from '../../src/config/runtime-config.js';
// import { CacheService } from '../../src/infrastructure/cache/cache.service.js';
// import { AppLogger } from '../../src/infrastructure/logger/app-logger.js';
// import { testEnvironment } from '../fixtures/environment.js';
// import { assertInfraTestEnvironment } from '../setup/infra-safety.js';
//
// describe('Redis cache (real isolated namespace)', () => {
//   let cache: CacheService | undefined;
//   let control: ReturnType<typeof createClient> | undefined;
//   let prefix: string;
//   beforeAll(async () => {
//     assertInfraTestEnvironment(process.env);
//     prefix = `suite_${randomUUID().replaceAll('-', '')}`;
//     const env = parseEnvironment({
//       ...testEnvironment(),
//       ...process.env,
//       REDIS_KEY_PREFIX: prefix,
//     });
//     control = createClient({
//       socket: {
//         host: env.REDIS_HOST,
//         port: env.REDIS_PORT,
//         connectTimeout: 1000,
//         reconnectStrategy: false,
//       },
//       password: env.REDIS_PASSWORD || undefined,
//       database: env.REDIS_DB,
//     });
//     control.on('error', () => undefined);
//     await control.connect(); // Fail the suite if infra is missing; never report fail-soft as integration PASS.
//     const config = { env } as RuntimeConfig;
//     cache = new CacheService(config, new AppLogger(config));
//   });
//   afterAll(async () => {
//     await cache?.onModuleDestroy();
//     if (control?.isOpen) {
//       try {
//         await control.del([`${prefix}:roundtrip`, `${prefix}:expiring`]);
//       } finally {
//         control.destroy();
//       }
//     }
//   });
//   it('sets/gets, namespaces, expires and invalidates real Redis values', async () => {
//     if (!cache || !control) throw new Error('Redis was not initialized');
//     expect(await cache.set('roundtrip', { status: 'ok' }, 30)).toBe(true);
//     expect(await control.get(`${prefix}:roundtrip`)).toBe('{"status":"ok"}');
//     expect(await cache.get('roundtrip', (value) => value)).toEqual({
//       status: 'ok',
//     });
//     expect(await cache.del('roundtrip')).toBe(true);
//     expect(await cache.get('roundtrip', (value) => value)).toBeNull();
//     expect(await cache.set('expiring', 'short-lived', 1)).toBe(true);
//     await delay(1200);
//     expect(await cache.get('expiring', (value) => value)).toBeNull();
//   });
// });

// Kept as a no-test module so the original coverage can be restored with the Redis service.
export {};
