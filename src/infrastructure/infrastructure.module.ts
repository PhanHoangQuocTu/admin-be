import { Global, Module } from '@nestjs/common';
import { AppLogger } from './logger/app-logger.js';
// Redis is disabled for Phase 1 (ADR-006). To restore the optional cache, uncomment
// src/infrastructure/cache/cache.service.ts, re-import it here and add CacheService
// to both providers and exports below.
@Global()
@Module({
  providers: [AppLogger],
  exports: [AppLogger],
})
export class InfrastructureModule {}
