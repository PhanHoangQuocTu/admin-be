import { randomUUID } from 'node:crypto';
import {
  ValidationPipe,
  type INestApplication,
  RequestMethod,
} from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import express, { type Response, type NextFunction } from 'express';
import { RuntimeConfig } from './config/runtime-config.js';
import { AppLogger } from './infrastructure/logger/app-logger.js';
import type { HttpRequest } from './common/http/http-context.js';
import { errorSchema } from './common/http/api-contract.js';
import { validationExceptionFactory } from './common/http/validation.js';

export function configureApp(app: INestApplication): void {
  const config = app.get(RuntimeConfig).env;
  const logger = app.get(AppLogger);
  app.useLogger(logger);
  app
    .getHttpAdapter()
    .getInstance()
    .set('trust proxy', config.APP_TRUST_PROXY ? 1 : false);
  app.use((request: HttpRequest, response: Response, next: NextFunction) => {
    const supplied = request.header('x-request-id');
    request.requestId =
      supplied && /^[a-zA-Z0-9_-]{1,64}$/.test(supplied)
        ? supplied
        : randomUUID();
    response.setHeader('x-request-id', request.requestId);
    const started = performance.now();
    response.on('finish', () =>
      logger.log({
        event: 'http_request',
        requestId: request.requestId,
        method: request.method,
        path: request.route?.path ?? 'unmatched',
        status: response.statusCode,
        durationMs: Math.round(performance.now() - started),
      }),
    );
    next();
  });
  app.use(helmet());
  // Exact-origin allow-list, decided per request: untrusted origins get no CORS headers at
  // all (not even Allow-Credentials), and credentials are never combined with a wildcard.
  app.enableCors(
    (
      request: HttpRequest,
      callback: (error: Error | null, options?: CorsOptions) => void,
    ) => {
      const origin = request.header('origin');
      const trusted =
        origin !== undefined && config.APP_CORS_ORIGINS.includes(origin);
      callback(null, {
        // NEVER `false`: the cors package treats a falsy origin as the `*` wildcard.
        origin: trusted ? origin : [],
        credentials: trusted && config.APP_CORS_CREDENTIALS,
        exposedHeaders: ['Content-Disposition', 'X-Request-Id', 'Retry-After'],
      });
    },
  );
  app.use(express.json({ limit: config.HTTP_BODY_LIMIT }));
  app.use(
    express.urlencoded({ extended: false, limit: config.HTTP_BODY_LIMIT }),
  );
  app.setGlobalPrefix(config.APP_API_PREFIX, {
    exclude: [
      { path: '/', method: RequestMethod.GET },
      { path: 'health', method: RequestMethod.GET },
    ],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      validationError: { target: false, value: false },
      // Field-level 422 envelope with precise nested paths (spec §13.5).
      exceptionFactory: validationExceptionFactory,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.enableShutdownHooks();
  if (config.SWAGGER_ENABLED && config.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle(config.APP_NAME)
        .setDescription(
          'Admin API. Bearer access token in the Authorization header; the rotating refresh token travels only in the HttpOnly cookie "refresh_token" (Path=/api/v1/admin/auth). While mustChangePassword is true only GET /admin/auth/me, POST /admin/auth/change-password and POST /admin/auth/logout are allowed (code PASSWORD_CHANGE_REQUIRED).',
        )
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    for (const path of Object.values(document.paths)) {
      for (const operation of Object.values(path ?? {})) {
        if (
          typeof operation !== 'object' ||
          operation === null ||
          !('responses' in operation)
        )
          continue;
        for (const status of [
          '400',
          '401',
          '403',
          '404',
          '409',
          '422',
          '429',
          '500',
          '503',
        ]) {
          operation.responses[status] ??= {
            description: `HTTP ${status}`,
            content: { 'application/json': { schema: errorSchema } },
          };
        }
      }
    }
    SwaggerModule.setup('docs', app, document);
  }
}
