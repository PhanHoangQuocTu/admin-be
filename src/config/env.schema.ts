import { z } from 'zod';

/** Development-only bootstrap credential from the spec; rejected in production. */
export const DEFAULT_DEV_ADMIN_PASSWORD = 'admin123@';

const boolean = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');
const positive = z.coerce.number().int().positive();
const port = positive.max(65535);
const secret = z
  .string()
  .min(32)
  .max(512)
  .refine((value) => value.trim().length >= 32)
  .refine((value) => !/replace|example|your[_ -]|change.?me/i.test(value));
const origins = z
  .string()
  .default('')
  .transform((value, context) => {
    const values = [
      ...new Set(
        value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];
    for (const origin of values) {
      try {
        const url = new URL(origin);
        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.origin !== origin
        )
          throw new Error('origin');
      } catch {
        context.addIssue({ code: 'custom', message: 'Invalid HTTP origin' });
      }
    }
    return values;
  });

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    APP_NAME: z.string().min(1).max(100).default('nestjs-backend-boilerplate'),
    APP_PORT: port.default(3000),
    APP_HOST: z.string().min(1).default('0.0.0.0'),
    APP_API_PREFIX: z
      .string()
      .regex(/^[a-zA-Z0-9]+(?:\/[a-zA-Z0-9]+)*$/)
      .default('api/v1'),
    APP_CORS_ORIGINS: origins,
    APP_CORS_CREDENTIALS: boolean.default(false),
    APP_TRUST_PROXY: boolean.default(false),
    DB_HOST: z.string().min(1).default('localhost'),
    DB_PORT: port.default(5432),
    DB_USERNAME: z.string().trim().min(1).max(63),
    DB_PASSWORD: z
      .string()
      .min(1)
      .max(512)
      .refine((value) => value.trim().length > 0),
    DB_DATABASE: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,62}$/),
    DB_SSL: boolean.default(false),
    DB_POOL_SIZE: positive.max(100).default(10),
    JWT_ACCESS_SECRET: secret,
    JWT_ACCESS_TTL_SECONDS: positive.max(3600).default(900),
    // Refresh tokens are opaque random values stored hashed in PostgreSQL; this is their TTL.
    JWT_REFRESH_TTL_SECONDS: positive.max(2592000).default(604800),
    JWT_ISSUER: z.string().min(1).default('nestjs-boilerplate'),
    JWT_AUDIENCE: z.string().min(1).default('nestjs-boilerplate-api'),
    // Refresh cookie. AUTH_COOKIE_SECURE defaults to true only in production.
    AUTH_COOKIE_SECURE: boolean.optional(),
    AUTH_COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    // Login brute-force policy (durable, PostgreSQL-backed): failures per window.
    AUTH_LOGIN_WINDOW_SECONDS: positive.max(86400).default(900),
    AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT_IP: positive.max(1000).default(5),
    AUTH_LOGIN_MAX_FAILURES_PER_IP: positive.max(10000).default(30),
    AUTH_LOGIN_MAX_FAILURES_PER_ACCOUNT: positive.max(10000).default(50),
    // Seeding. The development bootstrap admin is created only when ENABLE_DEV_SEED=true.
    ENABLE_DEV_SEED: boolean.default(false),
    BOOTSTRAP_ADMIN_EMAIL: z
      .string()
      .email()
      .max(254)
      .default('tuphan694@gmail.com'),
    BOOTSTRAP_ADMIN_FULL_NAME: z
      .string()
      .min(2)
      .max(150)
      .default('System Administrator'),
    BOOTSTRAP_ADMIN_PASSWORD: z.string().max(128).optional(),
    // Vocabulary import limits (synchronous, PostgreSQL-staged).
    IMPORT_MAX_FILE_SIZE_BYTES: positive.max(20971520).default(5242880),
    IMPORT_MAX_ROWS: positive.max(20000).default(2000),
    IMPORT_STAGING_TTL_SECONDS: positive.max(604800).default(86400),
    // Unfinished (uploaded/mapped/validated/importing) batches one administrator may hold.
    IMPORT_MAX_ACTIVE_BATCHES: positive.max(100).default(5),
    // Redis integration is disabled for Phase 1 (see docs/engineering/DECISIONS.md ADR-006).
    // Re-enable only when a later phase needs distributed caching, messaging or queues.
    // REDIS_HOST: z.string().min(1).default('localhost'),
    // REDIS_PORT: port.default(6379),
    // REDIS_PASSWORD: z.string().default(''),
    // REDIS_DB: z.coerce.number().int().min(0).max(15).default(0),
    // REDIS_KEY_PREFIX: z
    //   .string()
    //   .regex(/^[a-zA-Z0-9_-]+$/)
    //   .default('nestjs-boilerplate'),
    // REDIS_DEFAULT_TTL_SECONDS: positive.max(86400).default(60),
    SWAGGER_ENABLED: boolean.default(false),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    HTTP_BODY_LIMIT: z
      .string()
      .regex(/^[1-9]\d*(kb|mb)$/)
      .refine((value) => {
        const quantity = Number.parseInt(value, 10);
        return quantity <= (value.endsWith('mb') ? 10 : 10240);
      })
      .default('1mb'),
    THROTTLE_TTL_SECONDS: positive.max(3600).default(60),
    THROTTLE_LIMIT: positive.max(10000).default(60),
    OBSERVE_APP_KEY: z.string().default(''),
    OBSERVE_APP_SECRET: z.string().default(''),
  })
  .superRefine((env, context) => {
    if (
      env.AUTH_COOKIE_SAME_SITE === 'none' &&
      env.AUTH_COOKIE_SECURE === false
    )
      context.addIssue({
        code: 'custom',
        path: ['AUTH_COOKIE_SECURE'],
        message: 'SameSite=None requires a Secure cookie',
      });
    if (env.APP_CORS_CREDENTIALS && env.APP_CORS_ORIGINS.length === 0)
      context.addIssue({
        code: 'custom',
        path: ['APP_CORS_ORIGINS'],
        message: 'Credentialed CORS requires explicit origins',
      });
    if (Boolean(env.OBSERVE_APP_KEY) !== Boolean(env.OBSERVE_APP_SECRET))
      context.addIssue({
        code: 'custom',
        path: ['OBSERVE_APP_KEY'],
        message: 'Both credentials required',
      });
    if (env.NODE_ENV === 'production') {
      if (/replace|example|postgres|password|change.?me/i.test(env.DB_PASSWORD))
        context.addIssue({
          code: 'custom',
          path: ['DB_PASSWORD'],
          message: 'Production credential required',
        });
      if (env.SWAGGER_ENABLED)
        context.addIssue({
          code: 'custom',
          path: ['SWAGGER_ENABLED'],
          message: 'Disabled in production',
        });
      if (env.AUTH_COOKIE_SECURE === false)
        context.addIssue({
          code: 'custom',
          path: ['AUTH_COOKIE_SECURE'],
          message: 'Secure cookie required in production',
        });
      // The default development credential must never reach production.
      if (env.ENABLE_DEV_SEED)
        context.addIssue({
          code: 'custom',
          path: ['ENABLE_DEV_SEED'],
          message: 'Development seed is forbidden in production',
        });
      if (
        env.BOOTSTRAP_ADMIN_PASSWORD !== undefined &&
        (env.BOOTSTRAP_ADMIN_PASSWORD.length < 12 ||
          env.BOOTSTRAP_ADMIN_PASSWORD === DEFAULT_DEV_ADMIN_PASSWORD)
      )
        context.addIssue({
          code: 'custom',
          path: ['BOOTSTRAP_ADMIN_PASSWORD'],
          message: 'Production bootstrap password must be strong',
        });
    }
  })
  .transform((env) => ({
    ...env,
    AUTH_COOKIE_SECURE: env.AUTH_COOKIE_SECURE ?? env.NODE_ENV === 'production',
  }));

export type Env = z.infer<typeof envSchema>;
