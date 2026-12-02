import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import type { Response } from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../../src/bootstrap.js';
import type { Env } from '../../src/config/env.schema.js';
import { parseEnvironment } from '../../src/config/env.validation.js';
import { Role, RecordStatus } from '../../src/database/entities/enums.js';
import { User } from '../../src/database/entities/user.entity.js';
import { hashPassword } from '../../src/modules/auth/password.service.js';
import { seedCategories } from '../../src/database/seeds/seed-categories.js';
import { testEnvironment } from '../fixtures/environment.js';
import { assertInfraTestEnvironment } from './infra-safety.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from './isolated-database.js';

export const STRONG_PASSWORD = 'Valid-integration-password-2026';

export interface TestUserOptions {
  role?: Role;
  status?: RecordStatus;
  password?: string | null;
  mustChangePassword?: boolean;
  fullName?: string;
  email?: string;
}

export interface TestUser {
  id: string;
  email: string;
  password: string | null;
  role: Role;
}

export interface HarnessOptions {
  env?: Record<string, string>;
  categories?: boolean;
}

export interface CallOptions {
  token?: string;
  body?: unknown;
  query?: Record<string, string | number | string[]>;
  headers?: Record<string, string>;
  cookie?: string;
  ip?: string;
  /** Extra multipart text fields sent with `attach`. */
  fields?: Record<string, string>;
  attach?: {
    field: string;
    buffer: Buffer;
    filename: string;
    contentType?: string;
  };
}

/**
 * Real PostgreSQL + the production AppModule in an isolated schema. Every suite gets its
 * own schema (migrations applied) so suites never share or mutate developer data.
 */
export class TestApp {
  private ipCounter = 1;
  private constructor(
    readonly app: INestApplication<App>,
    readonly database: IsolatedDatabase,
    readonly env: Env,
  ) {}

  static async create(options: HarnessOptions = {}): Promise<TestApp> {
    assertInfraTestEnvironment(process.env);
    const environment = {
      ...testEnvironment(),
      ...process.env,
      APP_TRUST_PROXY: 'true',
      LOG_LEVEL: 'error',
      OBSERVE_APP_KEY: '',
      OBSERVE_APP_SECRET: '',
      THROTTLE_LIMIT: '10000',
      IMPORT_MAX_ACTIVE_BATCHES: '100',
      ...options.env,
    };
    for (const [key, value] of Object.entries(environment))
      if (value !== undefined) vi.stubEnv(key, value);
    const env = parseEnvironment(environment);
    const database = await createIsolatedDatabase(env);
    try {
      await database.source.runMigrations({ transaction: 'all' });
      if (options.categories) await seedCategories(database.source);
      const { AppModule } = await import('../../src/app.module.js');
      const fixture = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(DataSource)
        .useValue(database.source)
        .compile();
      const app = fixture.createNestApplication<INestApplication<App>>({
        bodyParser: false,
      });
      configureApp(app);
      await app.init();
      return new TestApp(app, database, env);
    } catch (error) {
      await database.dispose();
      throw error;
    }
  }

  get source(): DataSource {
    return this.database.source;
  }

  async dispose(): Promise<void> {
    try {
      await this.app.close();
    } finally {
      await this.database.dispose();
      vi.unstubAllEnvs();
    }
  }

  /** Each call simulates a distinct client IP unless `ip` is given (login throttling is per IP). */
  nextIp(): string {
    this.ipCounter += 1;
    return `10.${(this.ipCounter >> 16) & 255}.${(this.ipCounter >> 8) & 255}.${this.ipCounter & 255}`;
  }

  call(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    options: CallOptions = {},
  ) {
    const url = path.startsWith('/health') ? path : `/api/v1${path}`;
    let req = request(this.app.getHttpServer())
      [method](url)
      .set('X-Forwarded-For', options.ip ?? this.nextIp());
    if (options.token)
      req = req.set('Authorization', `Bearer ${options.token}`);
    if (options.cookie) req = req.set('Cookie', options.cookie);
    for (const [name, value] of Object.entries(options.headers ?? {}))
      req = req.set(name, value);
    if (options.query) req = req.query(options.query);
    if (options.attach) {
      for (const [name, value] of Object.entries(options.fields ?? {}))
        req = req.field(name, value);
      req = req.attach(options.attach.field, options.attach.buffer, {
        filename: options.attach.filename,
        contentType: options.attach.contentType,
      });
    } else if (options.body !== undefined)
      req = req.send(options.body as object);
    return req;
  }
  get = (path: string, options?: CallOptions) =>
    this.call('get', path, options);
  post = (path: string, options?: CallOptions) =>
    this.call('post', path, options);
  put = (path: string, options?: CallOptions) =>
    this.call('put', path, options);
  patch = (path: string, options?: CallOptions) =>
    this.call('patch', path, options);
  delete = (path: string, options?: CallOptions) =>
    this.call('delete', path, options);

  async createUser(options: TestUserOptions = {}): Promise<TestUser> {
    const id = randomUUID();
    const role = options.role ?? Role.ADMIN;
    const email = (
      options.email ?? `${role.toLowerCase()}-${id.slice(0, 8)}@example.test`
    ).toLowerCase();
    const password =
      options.password === undefined ? STRONG_PASSWORD : options.password;
    await this.source.getRepository(User).insert({
      id,
      fullName: options.fullName ?? `Test ${role} ${id.slice(0, 4)}`,
      email,
      normalizedEmail: email,
      passwordHash: password === null ? null : await hashPassword(password),
      role,
      status: options.status ?? RecordStatus.ACTIVE,
      mustChangePassword: options.mustChangePassword ?? false,
      archivedAt: options.status === RecordStatus.ARCHIVED ? new Date() : null,
    });
    return { id, email, password, role };
  }

  /** Logs in over HTTP and returns the bearer token plus the refresh cookie. */
  async login(
    user: { email: string; password: string | null },
    ip?: string,
  ): Promise<{
    response: Response;
    token: string;
    cookie: string | undefined;
  }> {
    const response = await this.post('/admin/auth/login', {
      body: { email: user.email, password: user.password },
      ip,
    });
    return {
      response,
      token: (response.body?.data?.accessToken as string | undefined) ?? '',
      cookie: refreshCookieOf(response),
    };
  }

  /** Creates a user directly and returns a ready-to-use bearer token. */
  async actor(options: TestUserOptions = {}) {
    const user = await this.createUser(options);
    const session = await this.login(
      user as { email: string; password: string },
    );
    if (!session.token)
      throw new Error(`Login failed in harness: ${session.response.status}`);
    return { ...user, token: session.token, cookie: session.cookie };
  }
}

export function refreshCookieOf(response: Response): string | undefined {
  const raw = response.headers['set-cookie'] as unknown as
    string[] | string | undefined;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const match = list.find((value) => value.startsWith('refresh_token='));
  const pair = match?.split(';')[0];
  return pair && pair !== 'refresh_token=' ? pair : undefined;
}
