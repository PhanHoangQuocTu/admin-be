import {
  Body,
  Controller,
  Get,
  Post,
  type INestApplication,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { DataSource } from 'typeorm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppController } from '../src/app.controller.js';
import { AppService } from '../src/app.service.js';
import { configureApp } from '../src/bootstrap.js';
import { ApiExceptionFilter } from '../src/common/http/api-exception.filter.js';
import { ResponseInterceptor } from '../src/common/http/response.interceptor.js';
import { parseEnvironment } from '../src/config/env.validation.js';
import { RuntimeConfig } from '../src/config/runtime-config.js';
import { AppLogger } from '../src/infrastructure/logger/app-logger.js';
import { HealthController } from '../src/modules/health/health.controller.js';
import { HealthService } from '../src/modules/health/health.service.js';
import { AuthController } from '../src/modules/auth/auth.controller.js';
import { AuthCookieService } from '../src/modules/auth/auth-cookie.service.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { Public } from '../src/modules/authorization/auth.decorators.js';
import {
  AuthenticationGuard,
  PermissionsGuard,
} from '../src/modules/authorization/auth.guards.js';
import { UsersController } from '../src/modules/users/users.controller.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { testEnvironment } from './fixtures/environment.js';

class ExampleDto {
  @IsNotEmpty() @IsString() exampleEn!: string;
}
class SenseDto {
  @IsNotEmpty() @IsString() ipaUS!: string;
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  @ArrayMinSize(1)
  examples!: ExampleDto[];
}
class AggregateDto {
  @IsNotEmpty() @IsString() word!: string;
  @ValidateNested({ each: true })
  @Type(() => SenseDto)
  @ArrayMinSize(1)
  senses!: SenseDto[];
}

/** Test-only routes exercise the pipeline without exposing public debug APIs. */
@Controller('fixture')
@Public()
class HttpFixtureController {
  @Post('input') input(@Body() body: AggregateDto) {
    return { word: body.word };
  }
  @Get('failure') failure() {
    throw new Error('password=private SQL SELECT secret FROM users');
  }
  @Get('limited') @Throttle({ default: { limit: 2, ttl: 60000 } }) limited() {
    return { ok: true };
  }
}

describe('HTTP contracts and security (real pipeline, dependency boundaries stubbed)', () => {
  let app: INestApplication<App>;
  const query = vi.fn();
  const login = vi.fn();
  const refresh = vi.fn();
  const logout = vi.fn();
  const loginResult = {
    refreshToken: 'opaque-refresh-token-value',
    refreshExpiresAt: new Date(Date.now() + 3600_000),
    body: {
      accessToken: 'access.jwt.value',
      tokenType: 'Bearer',
      expiresIn: 900,
      requiresPasswordChange: false,
      user: {
        id: 'u1',
        fullName: 'Admin',
        email: 'a@example.test',
        role: 'ADMIN',
        status: 'ACTIVE',
      },
      permissions: ['dashboard:read'],
    },
  };

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 1000 }])],
      controllers: [
        AppController,
        HealthController,
        AuthController,
        UsersController,
        HttpFixtureController,
      ],
      providers: [
        AppService,
        AppLogger,
        HealthService,
        AuthCookieService,
        {
          provide: RuntimeConfig,
          useValue: {
            env: parseEnvironment({
              ...testEnvironment(),
              HTTP_BODY_LIMIT: '1kb',
            }),
          },
        },
        { provide: DataSource, useValue: { query } },
        { provide: AuthService, useValue: { login, refresh, logout } },
        { provide: UsersService, useValue: {} },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthenticationGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
        { provide: APP_FILTER, useClass: ApiExceptionFilter },
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
      ],
    }).compile();
    app = fixture.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
  });
  beforeEach(() => {
    query.mockReset().mockResolvedValue([{ '?column?': 1 }]);
    login.mockReset().mockResolvedValue(loginResult);
    refresh.mockReset().mockResolvedValue(loginResult);
    logout.mockReset().mockResolvedValue(undefined);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('serves the API name at GET / without wrapping or prefix', async () => {
    await request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Admin Console API');
  });

  it('wraps liveness in the full standard envelope with the request ID', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'valid_request-123')
      .expect(200);
    expect(response.body).toEqual({
      success: true,
      statusCode: 200,
      code: 'SUCCESS',
      message: 'Thao tác thành công.',
      data: { status: 'ok' },
      meta: null,
      errors: [],
      requestId: 'valid_request-123',
      timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
    });
    expect(response.headers['x-request-id']).toBe('valid_request-123');
    expect(query).not.toHaveBeenCalled();
  });

  it('replaces unsafe and excessively long correlation IDs', async () => {
    for (const value of ['unsafe request id', 'a'.repeat(65)]) {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health/live')
        .set('x-request-id', value)
        .expect(200);
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.body.requestId).toBe(response.headers['x-request-id']);
    }
  });

  it('keeps liveness healthy when PostgreSQL fails and safely returns readiness 503', async () => {
    query.mockRejectedValueOnce(
      new Error('postgres://password@private.internal'),
    );
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(503);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      data: null,
      errors: [],
    });
    expect(JSON.stringify(response.body)).not.toMatch(
      /postgres|password|private.internal/,
    );
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });

  it('exposes public /health checking only PostgreSQL (no Redis)', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(response.body.data).toEqual({
      status: 'ok',
      checks: { database: 'up' },
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
    query.mockRejectedValueOnce(new Error('sensitive database connection'));
    const failed = await request(app.getHttpServer())
      .get('/health')
      .expect(503);
    expect(failed.body.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(failed.body)).not.toContain('sensitive');
  });

  it('maps unknown routes to the standard 404 envelope', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/absent')
      .expect(404);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      data: null,
      requestId: expect.any(String),
    });
  });

  it('returns Helmet security headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows configured CORS origins and omits allow-origin for others', async () => {
    const allowed = await request(app.getHttpServer())
      .options('/api/v1/admin/auth/login')
      .set('Origin', 'https://allowed.test')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://allowed.test',
    );
    const denied = await request(app.getHttpServer())
      .options('/api/v1/admin/auth/login')
      .set('Origin', 'https://untrusted.test')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns field-level 422 errors with precise nested paths', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/fixture/input')
      .send({
        word: 'book',
        senses: [
          { ipaUS: '/bʊk/', examples: [{ exampleEn: 'ok' }] },
          { ipaUS: '', examples: [{ exampleEn: '' }, {}] },
        ],
      })
      .expect(422);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 422,
      code: 'VALIDATION_FAILED',
      data: null,
    });
    const fields = response.body.errors.map(
      (error: { field: string }) => error.field,
    );
    expect(fields).toEqual(
      expect.arrayContaining([
        'senses[1].ipaUS',
        'senses[1].examples[0].exampleEn',
        'senses[1].examples[1].exampleEn',
      ]),
    );
    expect(response.body.errors[0]).toEqual(
      expect.objectContaining({
        code: 'REQUIRED_FIELD',
        message: expect.any(String),
      }),
    );
  });

  it.each([
    {},
    { word: 'book' },
    { word: 'book', senses: [] },
    {
      word: 'book',
      senses: [{ ipaUS: 'x', examples: [{ exampleEn: 'a' }] }],
      role: 'SUPER_ADMIN',
    },
  ])('rejects invalid or unknown DTO fields %j', async (body) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/fixture/input')
      .send(body)
      .expect(422);
    expect(response.body.code).toBe('VALIDATION_FAILED');
    expect(response.body.errors.length).toBeGreaterThan(0);
  });

  it('flags unknown fields with UNKNOWN_FIELD (mass-assignment protection)', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/fixture/input')
      .send({
        word: 'a',
        senses: [{ ipaUS: 'x', examples: [{ exampleEn: 'a' }] }],
        role: 'SUPER_ADMIN',
      })
      .expect(422);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ field: 'role', code: 'UNKNOWN_FIELD' }),
    );
  });

  it('handles malformed JSON and body-size limits safely', async () => {
    const malformed = await request(app.getHttpServer())
      .post('/api/v1/fixture/input')
      .set('Content-Type', 'application/json')
      .send('{"password":')
      .expect(400);
    expect(malformed.body.code).toBe('BAD_REQUEST');
    const oversized = await request(app.getHttpServer())
      .post('/api/v1/fixture/input')
      .send({ value: 'x'.repeat(2048) })
      .expect(413);
    expect(oversized.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects admin endpoints without a bearer token (401 AUTH_UNAUTHORIZED)', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .expect(401);
    expect(response.body).toMatchObject({
      code: 'AUTH_UNAUTHORIZED',
      message: 'Vui lòng đăng nhập để tiếp tục.',
    });
  });

  it('redacts SQL, exception messages, stack traces and secrets from 500 responses', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/fixture/failure')
      .expect(500);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      data: null,
    });
    expect(JSON.stringify(response.body)).not.toMatch(
      /password|SELECT|secret|stack|\.ts/,
    );
  });

  it('enforces route-specific throttling with the standard 429 envelope', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/fixture/limited')
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/fixture/limited')
      .expect(200);
    const response = await request(app.getHttpServer())
      .get('/api/v1/fixture/limited')
      .expect(429);
    expect(response.body.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  describe('refresh cookie', () => {
    it('sets an HttpOnly, path-scoped, SameSite cookie and never returns the refresh token in JSON', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/auth/login')
        .send({ email: 'a@example.test', password: 'whatever' })
        .expect(200);
      const cookie = String(response.headers['set-cookie']);
      expect(cookie).toContain('refresh_token=opaque-refresh-token-value');
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toContain('Path=/api/v1/admin/auth');
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).not.toMatch(/Secure/i); // test env is not production
      expect(response.body.code).toBe('LOGIN_SUCCESS');
      expect(JSON.stringify(response.body)).not.toContain(
        'opaque-refresh-token-value',
      );
      expect(response.body.data.accessToken).toBe('access.jwt.value');
    });

    it('reads the refresh cookie and rejects untrusted Origins (CSRF defense)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/admin/auth/refresh')
        .set('Cookie', 'other=1; refresh_token=abc123')
        .set('Origin', 'https://allowed.test')
        .expect(200);
      expect(refresh).toHaveBeenCalledWith('abc123', expect.anything());
      const forbidden = await request(app.getHttpServer())
        .post('/api/v1/admin/auth/refresh')
        .set('Cookie', 'refresh_token=abc123')
        .set('Origin', 'https://evil.test')
        .expect(403);
      expect(forbidden.body.code).toBe('ACCESS_FORBIDDEN');
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('logout is idempotent and clears the cookie even without a session', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/admin/auth/logout')
        .expect(200);
      expect(String(response.headers['set-cookie'])).toMatch(/refresh_token=;/);
    });
  });

  it('generates prefixed OpenAPI routes, bearer security and the real envelope schema', async () => {
    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(response.body.openapi).toMatch(/^3\./);
    for (const route of [
      '/health',
      '/api/v1/admin/auth/login',
      '/api/v1/admin/auth/me',
      '/api/v1/admin/users',
      '/api/v1/admin/users/{id}/role',
    ])
      expect(response.body.paths).toHaveProperty(route);
    expect(response.body.components.securitySchemes.bearer.type).toBe('http');
    const me = response.body.paths['/api/v1/admin/auth/me'].get;
    expect(me.security).toContainEqual({ bearer: [] });
    const schema = me.responses['200'].content['application/json'].schema;
    expect(schema.required).toEqual(
      expect.arrayContaining([
        'success',
        'statusCode',
        'code',
        'message',
        'data',
        'meta',
        'errors',
        'requestId',
        'timestamp',
      ]),
    );
    const list =
      response.body.paths['/api/v1/admin/users'].get.responses['200'].content[
        'application/json'
      ].schema;
    expect(list.properties.meta.properties.pagination.required).toContain(
      'totalItems',
    );
    expect(
      response.body.paths['/api/v1/admin/users'].get.responses['422'],
    ).toBeDefined();
  });
});
