// Redis integration is disabled for Phase 1 (see docs/engineering/DECISIONS.md ADR-006).
// Re-enable only when a later phase needs distributed caching, messaging or queues:
// uncomment this file, re-add CacheService to InfrastructureModule and restore REDIS_* in env.schema.ts.
//
// import { CacheService } from '../../src/infrastructure/cache/cache.service.js';
// import { RuntimeConfig } from '../../src/config/runtime-config.js';
// import { parseEnvironment } from '../../src/config/env.validation.js';
// import { AppLogger } from '../../src/infrastructure/logger/app-logger.js';
// import { testEnvironment } from '../fixtures/environment.js';
//
// const client = vi.hoisted(() => ({
//   isReady: false,
//   isOpen: false,
//   connect: vi.fn(),
//   get: vi.fn(),
//   set: vi.fn(),
//   del: vi.fn(),
//   destroy: vi.fn(),
//   on: vi.fn(),
// }));
// vi.mock('redis', () => ({ createClient: () => client }));
//
// describe('CacheService (Redis connection boundary)', () => {
//   let cache: CacheService;
//   beforeEach(() => {
//     vi.clearAllMocks();
//     client.isReady = false;
//     client.isOpen = false;
//     client.connect.mockImplementation(async () => {
//       client.isReady = true;
//       client.isOpen = true;
//     });
//     client.get.mockResolvedValue(null);
//     client.set.mockResolvedValue('OK');
//     client.del.mockResolvedValue(1);
//     const config = {
//       env: parseEnvironment({
//         ...testEnvironment(),
//         REDIS_KEY_PREFIX: 'unit-fixture',
//       }),
//     } as RuntimeConfig;
//     cache = new CacheService(config, new AppLogger(config));
//   });
//   afterEach(async () => {
//     await cache.onModuleDestroy();
//   });
//
//   it('serializes namespaced values with explicit expiry and parses typed results', async () => {
//     expect(await cache.set('status', { count: 2 }, 30)).toBe(true);
//     expect(client.set).toHaveBeenCalledWith(
//       'unit-fixture:status',
//       '{"count":2}',
//       { EX: 30 },
//     );
//     client.get.mockResolvedValue('{"count":2}');
//     const parse = (value: unknown): { count: number } => {
//       if (
//         typeof value !== 'object' ||
//         value === null ||
//         !('count' in value) ||
//         typeof value.count !== 'number'
//       )
//         throw new Error('Invalid cache payload');
//       return { count: value.count };
//     };
//     expect(await cache.get('status', parse)).toEqual({ count: 2 });
//     expect(client.connect).toHaveBeenCalledTimes(1);
//   });
//   it('uses default TTL and invalidates the identical namespaced key', async () => {
//     await cache.set('status', 'ok');
//     expect(client.set).toHaveBeenCalledWith('unit-fixture:status', '"ok"', {
//       EX: 60,
//     });
//     expect(await cache.del('status')).toBe(true);
//     expect(client.del).toHaveBeenCalledWith('unit-fixture:status');
//   });
//   it('treats absent, corrupt and invalid cached payloads as misses', async () => {
//     const parse = vi.fn(() => {
//       throw new Error('shape mismatch');
//     });
//     expect(await cache.get('missing', parse)).toBeNull();
//     expect(parse).not.toHaveBeenCalled();
//     client.get.mockResolvedValue('not-json');
//     expect(await cache.get('corrupt', parse)).toBeNull();
//     client.get.mockResolvedValue('{}');
//     expect(await cache.get('wrong-shape', parse)).toBeNull();
//   });
//   it('fails soft on connection outage and permits a later connection attempt', async () => {
//     client.connect.mockRejectedValueOnce(new Error('offline'));
//     expect(await cache.get('status', (value) => value)).toBeNull();
//     expect(await cache.set('status', 'recovered')).toBe(true);
//     expect(client.connect).toHaveBeenCalledTimes(2);
//   });
//   it('fails soft on command errors for reads, writes and invalidation', async () => {
//     client.get.mockRejectedValue(new Error('read timeout'));
//     client.set.mockRejectedValue(new Error('write timeout'));
//     client.del.mockRejectedValue(new Error('delete timeout'));
//     expect(await cache.get('status', (value) => value)).toBeNull();
//     expect(await cache.set('status', 'ok')).toBe(false);
//     expect(await cache.del('status')).toBe(false);
//   });
//   it.each([0, -1, 1.1, 86401, Number.NaN])(
//     'rejects unsafe TTL %s before connecting',
//     async (ttl) => {
//       await expect(cache.set('status', 'ok', ttl)).rejects.toThrow(
//         'Invalid cache TTL',
//       );
//       expect(client.connect).not.toHaveBeenCalled();
//     },
//   );
//   it.each(['', 'a'.repeat(201), 'line\nbreak', 'spaces key'])(
//     'rejects unsafe key %j',
//     async (key) => {
//       await expect(cache.set(key, 'ok')).rejects.toThrow('Invalid cache key');
//       expect(client.connect).not.toHaveBeenCalled();
//     },
//   );
//   it('rejects values JSON cannot serialize', async () => {
//     await expect(cache.set('status', undefined)).rejects.toThrow(
//       'JSON serializable',
//     );
//     expect(client.connect).not.toHaveBeenCalled();
//   });
//   it('closes the Redis connection during application shutdown', async () => {
//     await cache.set('status', 'ok');
//     await cache.onModuleDestroy();
//     expect(client.destroy).toHaveBeenCalledTimes(1);
//     client.isOpen = false;
//   });
// });

// Kept as a no-test module so the original coverage can be restored with the Redis service.
export {};
