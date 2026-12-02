// Redis integration is disabled for Phase 1 (see docs/engineering/DECISIONS.md ADR-006).
// Re-enable only when a later phase needs distributed caching, messaging or queues:
// uncomment this file, re-add CacheService to InfrastructureModule and restore REDIS_* in env.schema.ts.
//
// import { Injectable, type OnModuleDestroy } from '@nestjs/common';
// import { createClient } from 'redis';
// import { RuntimeConfig } from '../../config/runtime-config.js';
// import { AppLogger } from '../logger/app-logger.js';
//
// /** Optional cache; never use this adapter for authorization. */
// @Injectable()
// export class CacheService implements OnModuleDestroy {
//   private readonly client;
//   private connecting: Promise<unknown> | undefined;
//   constructor(
//     private readonly config: RuntimeConfig,
//     private readonly logger: AppLogger,
//   ) {
//     const env = config.env;
//     this.client = createClient({
//       socket: {
//         host: env.REDIS_HOST,
//         port: env.REDIS_PORT,
//         connectTimeout: 1000,
//         reconnectStrategy: false,
//       },
//       password: env.REDIS_PASSWORD || undefined,
//       database: env.REDIS_DB,
//       disableOfflineQueue: true,
//       commandOptions: { timeout: 1000 },
//     });
//     this.client.on('error', () =>
//       this.logger.warn({ event: 'cache_unavailable' }),
//     );
//   }
//   private key(key: string): string {
//     if (!/^[a-zA-Z0-9:_-]{1,200}$/.test(key))
//       throw new Error('Invalid cache key');
//     return `${this.config.env.REDIS_KEY_PREFIX}:${key}`;
//   }
//   private async connect(): Promise<void> {
//     if (this.client.isReady) return;
//     this.connecting ??= this.client.connect().finally(() => {
//       this.connecting = undefined;
//     });
//     await this.connecting;
//   }
//   async get<T>(key: string, parse: (value: unknown) => T): Promise<T | null> {
//     const namespaced = this.key(key);
//     try {
//       await this.connect();
//       const value = await this.client.get(namespaced);
//       return value === null ? null : parse(JSON.parse(value) as unknown);
//     } catch {
//       return null;
//     }
//   }
//   async set(
//     key: string,
//     value: unknown,
//     ttl = this.config.env.REDIS_DEFAULT_TTL_SECONDS,
//   ): Promise<boolean> {
//     const namespaced = this.key(key);
//     if (!Number.isInteger(ttl) || ttl < 1 || ttl > 86400)
//       throw new Error('Invalid cache TTL');
//     const serialized = JSON.stringify(value);
//     if (serialized === undefined)
//       throw new Error('Value must be JSON serializable');
//     try {
//       await this.connect();
//       await this.client.set(namespaced, serialized, { EX: ttl });
//       return true;
//     } catch {
//       return false;
//     }
//   }
//   async del(key: string): Promise<boolean> {
//     const namespaced = this.key(key);
//     try {
//       await this.connect();
//       await this.client.del(namespaced);
//       return true;
//     } catch {
//       return false;
//     }
//   }
//   async onModuleDestroy(): Promise<void> {
//     if (this.client.isOpen) this.client.destroy();
//   }
// }

export {};
