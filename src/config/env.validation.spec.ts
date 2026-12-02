import { parseEnvironment, loadEnvironment } from './env.validation.js';
import { ConfigurationModule } from './configuration.module.js';
import { RuntimeConfig } from './runtime-config.js';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { readFileSync, existsSync } from 'node:fs';
import { parse } from 'dotenv';

const raw = {
  DB_USERNAME: 'test',
  DB_PASSWORD: 'unit-test-password',
  DB_DATABASE: 'boilerplate_test',
  JWT_ACCESS_SECRET: 'a'.repeat(48),
};

describe('environment validation', () => {
  it('parses defaults, explicit false and normalized origins', () => {
    const env = parseEnvironment({
      ...raw,
      APP_CORS_CREDENTIALS: 'false',
      APP_CORS_ORIGINS:
        ' http://localhost:3001, http://localhost:3001,https://web.test',
    });
    expect(env.APP_PORT).toBe(3000);
    expect(env.APP_CORS_CREDENTIALS).toBe(false);
    expect(env.APP_CORS_ORIGINS).toEqual([
      'http://localhost:3001',
      'https://web.test',
    ]);
  });
  it.each([
    { APP_PORT: '0' },
    { APP_PORT: '65536' },
    { APP_PORT: 'abc' },
    { APP_PORT: '' },
    { APP_CORS_ORIGINS: '*' },
    { APP_CORS_ORIGINS: 'https://web.test/path' },
    { APP_CORS_ORIGINS: 'file:///app' },
    { APP_CORS_CREDENTIALS: 'yes' },
    { NODE_ENV: 'staging' },
    { DB_USERNAME: '' },
    { DB_PASSWORD: '' },
    { DB_USERNAME: '   ' },
    { DB_PASSWORD: '   ' },
    { JWT_ACCESS_SECRET: ' '.repeat(48) },
    { JWT_ACCESS_SECRET: '' },
    { JWT_ACCESS_SECRET: 'replace_with_a_random_access_secret' },
    { JWT_REFRESH_TTL_SECONDS: '0' },
    { DB_POOL_SIZE: '101' },
    { AUTH_COOKIE_SAME_SITE: 'maybe' },
    { AUTH_COOKIE_SAME_SITE: 'none', AUTH_COOKIE_SECURE: 'false' },
    { APP_CORS_CREDENTIALS: 'true', APP_CORS_ORIGINS: '' },
    { IMPORT_MAX_ROWS: '0' },
    { BOOTSTRAP_ADMIN_EMAIL: 'not-an-email' },
    { THROTTLE_LIMIT: '-1' },
    { HTTP_BODY_LIMIT: 'anything' },
    { OBSERVE_APP_KEY: 'incomplete' },
  ])('rejects invalid environment without leaking values: %j', (change) => {
    expect(() => parseEnvironment({ ...raw, ...change })).toThrow(
      'Invalid environment configuration:',
    );
  });
  it('rejects missing secrets and production placeholders/docs', () => {
    expect(() => parseEnvironment({ NODE_ENV: 'production' })).toThrow(
      'JWT_ACCESS_SECRET',
    );
    expect(() =>
      parseEnvironment({
        ...raw,
        NODE_ENV: 'production',
        DB_PASSWORD: 'replace_me',
      }),
    ).toThrow('DB_PASSWORD');
    expect(() =>
      parseEnvironment({
        ...raw,
        NODE_ENV: 'production',
        SWAGGER_ENABLED: 'true',
      }),
    ).toThrow('SWAGGER_ENABLED');
  });
  it('rejects the development bootstrap setup in production', () => {
    const production = {
      ...raw,
      NODE_ENV: 'production',
      DB_PASSWORD: 'prod-strong-db-credential-9x',
    };
    expect(() =>
      parseEnvironment({ ...production, ENABLE_DEV_SEED: 'true' }),
    ).toThrow('ENABLE_DEV_SEED');
    expect(() =>
      parseEnvironment({
        ...production,
        BOOTSTRAP_ADMIN_PASSWORD: 'admin123@',
      }),
    ).toThrow('BOOTSTRAP_ADMIN_PASSWORD');
    expect(() =>
      parseEnvironment({ ...production, BOOTSTRAP_ADMIN_PASSWORD: 'short' }),
    ).toThrow('BOOTSTRAP_ADMIN_PASSWORD');
    expect(() =>
      parseEnvironment({ ...production, AUTH_COOKIE_SECURE: 'false' }),
    ).toThrow('AUTH_COOKIE_SECURE');
  });
  it('resolves the refresh cookie Secure flag from NODE_ENV unless overridden', () => {
    expect(parseEnvironment(raw).AUTH_COOKIE_SECURE).toBe(false);
    expect(
      parseEnvironment({
        ...raw,
        NODE_ENV: 'production',
        DB_PASSWORD: 'prod-strong-db-credential-9x',
      }).AUTH_COOKIE_SECURE,
    ).toBe(true);
    expect(
      parseEnvironment({ ...raw, AUTH_COOKIE_SECURE: 'true' })
        .AUTH_COOKIE_SECURE,
    ).toBe(true);
  });
  it('does not require or expose Redis configuration', () => {
    expect(Object.keys(parseEnvironment(raw)).join()).not.toMatch(/REDIS/);
  });
  it('does not include invalid secret values in diagnostics', () => {
    const supplied = 'sensitive-short-value';
    try {
      parseEnvironment({ ...raw, JWT_ACCESS_SECRET: supplied });
      throw new Error('Expected validation failure');
    } catch (error) {
      expect(String(error)).not.toContain(supplied);
    }
  });
  it('preserves legacy PORT, prioritizes APP_PORT', () => {
    expect(parseEnvironment({ ...raw, PORT: '4000' }).APP_PORT).toBe(4000);
    expect(
      parseEnvironment({ ...raw, PORT: '4000', APP_PORT: '4001' }).APP_PORT,
    ).toBe(4001);
  });
  it('uses process environment ahead of dotenv and retains typed validated config', async () => {
    const file = existsSync('.env') ? parse(readFileSync('.env')) : {};
    vi.stubEnv('DB_USERNAME', raw.DB_USERNAME);
    vi.stubEnv('DB_PASSWORD', raw.DB_PASSWORD);
    vi.stubEnv('DB_DATABASE', raw.DB_DATABASE);
    vi.stubEnv('JWT_ACCESS_SECRET', raw.JWT_ACCESS_SECRET);
    vi.stubEnv('APP_PORT', '4599');
    try {
      expect(loadEnvironment().APP_PORT).toBe(4599);
      expect(
        parseEnvironment({ ...file, ...raw, APP_PORT: '4599' }).APP_PORT,
      ).toBe(4599);
      const module = await Test.createTestingModule({
        imports: [ConfigurationModule],
      }).compile();
      // Explicit construction also verifies the typed service contract under test transpilers.
      const runtime = new RuntimeConfig(module.get(ConfigService));
      expect(runtime.env.APP_PORT).toBe(4599);
      expect(runtime.env.APP_TRUST_PROXY).toBe(false);
      await module.close();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
