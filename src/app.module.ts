import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigurationModule } from './config/configuration.module.js';
import { RuntimeConfig } from './config/runtime-config.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { databaseOptions } from './database/database.options.js';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { VocabularyImportsModule } from './modules/vocabulary-imports/vocabulary-imports.module.js';
import { VocabularyModule } from './modules/vocabulary/vocabulary.module.js';
import { VocabularyCategoriesModule } from './modules/vocabulary-categories/vocabulary-categories.module.js';
import { ApiExceptionFilter } from './common/http/api-exception.filter.js';
import { ResponseInterceptor } from './common/http/response.interceptor.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigurationModule,
    InfrastructureModule,
    ScheduleModule.forRoot(),
    ObserveModule.forRootAsync({
      inject: [RuntimeConfig],
      useFactory: (config: RuntimeConfig) => ({
        enabled: Boolean(
          config.env.OBSERVE_APP_KEY && config.env.OBSERVE_APP_SECRET,
        ),
        appKey: config.env.OBSERVE_APP_KEY,
        appSecret: config.env.OBSERVE_APP_SECRET,
        serviceId: config.env.APP_NAME,
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [RuntimeConfig],
      useFactory: (config: RuntimeConfig) => ({
        ...databaseOptions(config.env),
        retryAttempts: 2,
        retryDelay: 1000,
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [RuntimeConfig],
      useFactory: (config: RuntimeConfig) => [
        {
          ttl: config.env.THROTTLE_TTL_SECONDS * 1000,
          limit: config.env.THROTTLE_LIMIT,
        },
      ],
    }),
    UsersModule,
    AuthModule,
    DashboardModule,
    // Order matters: modules owning static `/admin/vocabulary/*` segments (categories,
    // templates) are registered before VocabularyModule, whose `GET :id` would otherwise
    // capture them.
    VocabularyCategoriesModule,
    VocabularyImportsModule,
    VocabularyModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
