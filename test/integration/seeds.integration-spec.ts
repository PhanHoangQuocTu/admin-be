import { verify } from 'argon2';
import { DataSource } from 'typeorm';
import { parseEnvironment } from '../../src/config/env.validation.js';
import { RecordStatus, Role } from '../../src/database/entities/enums.js';
import { User } from '../../src/database/entities/user.entity.js';
import {
  seedBootstrapAdmin,
  SeedRefusedError,
  resolveBootstrapPassword,
} from '../../src/database/seeds/seed-admin.js';
import { testEnvironment } from '../fixtures/environment.js';
import { assertInfraTestEnvironment } from '../setup/infra-safety.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../setup/isolated-database.js';

const baseEnv = (extra: Record<string, string> = {}) =>
  parseEnvironment({
    ...testEnvironment(),
    ...process.env,
    ENABLE_DEV_SEED: 'true',
    BOOTSTRAP_ADMIN_EMAIL: 'bootstrap@example.test',
    ...extra,
  });

describe('seeders (empty database, re-runs, safety rules)', () => {
  let database: IsolatedDatabase;
  let source: DataSource;
  beforeEach(async () => {
    assertInfraTestEnvironment(process.env);
    database = await createIsolatedDatabase(baseEnv());
    source = database.source;
    await source.runMigrations({ transaction: 'all' });
  });
  afterEach(async () => {
    await database?.dispose();
  });

  const bootstrapUser = () =>
    source
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.normalizedEmail = :email', {
        email: 'bootstrap@example.test',
      })
      .getOne();

  it('creates the SUPER_ADMIN on an empty database with a verified Argon2id hash and forced password change', async () => {
    expect(await seedBootstrapAdmin(source, baseEnv())).toBe('created');
    const admin = (await bootstrapUser())!;
    expect(admin).toMatchObject({
      role: Role.SUPER_ADMIN,
      status: RecordStatus.ACTIVE,
      mustChangePassword: true,
      authVersion: 0,
      fullName: 'System Administrator',
    });
    expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verify(admin.passwordHash!, 'admin123@')).toBe(true);
    expect(admin.passwordHash).not.toContain('admin123@');
  });

  it('never creates duplicates and never resets password, role, status or auth metadata', async () => {
    await seedBootstrapAdmin(source, baseEnv());
    const before = (await bootstrapUser())!;
    await source.query(
      `UPDATE users SET password_hash = 'rotated', must_change_password = false, status = 'INACTIVE', role = 'ADMIN', auth_version = 7 WHERE id = $1`,
      [before.id],
    );
    const messages: string[] = [];
    expect(
      await seedBootstrapAdmin(source, baseEnv(), (message) =>
        messages.push(message),
      ),
    ).toBe('exists');
    const after = (await bootstrapUser())!;
    expect(after).toMatchObject({
      id: before.id,
      passwordHash: 'rotated',
      mustChangePassword: false,
      status: RecordStatus.INACTIVE,
      role: Role.ADMIN,
      authVersion: 7,
    });
    expect(
      await source
        .getRepository(User)
        .countBy({ normalizedEmail: 'bootstrap@example.test' }),
    ).toBe(1);
    expect(messages.join(' ')).toMatch(/already exists/);
    expect(messages.join(' ')).not.toMatch(/admin123@|rotated|argon2/);
  });

  it('is case-insensitive about the existing email (no duplicate through casing)', async () => {
    await source.query(
      `INSERT INTO users (id, full_name, email, normalized_email, role) VALUES (gen_random_uuid(), 'Pre-existing', 'Bootstrap@Example.test', 'bootstrap@example.test', 'LEARNER')`,
    );
    expect(
      await seedBootstrapAdmin(
        source,
        baseEnv({ BOOTSTRAP_ADMIN_EMAIL: 'BOOTSTRAP@EXAMPLE.TEST' }),
      ),
    ).toBe('exists');
    expect(
      await source
        .getRepository(User)
        .countBy({ normalizedEmail: 'bootstrap@example.test' }),
    ).toBe(1);
    expect((await bootstrapUser())!.role).toBe(Role.LEARNER);
  });

  it('uses an explicit BOOTSTRAP_ADMIN_PASSWORD instead of the development default', async () => {
    await seedBootstrapAdmin(
      source,
      baseEnv({ BOOTSTRAP_ADMIN_PASSWORD: 'Explicit-Provisioned-Secret-9' }),
    );
    const admin = (await bootstrapUser())!;
    expect(
      await verify(admin.passwordHash!, 'Explicit-Provisioned-Secret-9'),
    ).toBe(true);
    expect(await verify(admin.passwordHash!, 'admin123@')).toBe(false);
  });

  it('skips (does nothing) unless ENABLE_DEV_SEED is true outside production', async () => {
    expect(
      await seedBootstrapAdmin(source, baseEnv({ ENABLE_DEV_SEED: 'false' })),
    ).toBe('skipped');
    expect(await bootstrapUser()).toBeNull();
    expect(
      resolveBootstrapPassword(baseEnv({ ENABLE_DEV_SEED: 'false' })),
    ).toBeNull();
  });

  it('refuses production seeding without an explicit strong password and rejects the default credential', async () => {
    const production = {
      NODE_ENV: 'production',
      DB_PASSWORD: 'prod-strong-db-credential-9x',
      ENABLE_DEV_SEED: 'false',
      SWAGGER_ENABLED: 'false',
    };
    const env = parseEnvironment({
      ...testEnvironment(),
      ...production,
      BOOTSTRAP_ADMIN_EMAIL: 'bootstrap@example.test',
    });
    await expect(seedBootstrapAdmin(source, env)).rejects.toBeInstanceOf(
      SeedRefusedError,
    );
    expect(await bootstrapUser()).toBeNull();
    // Unsafe configuration cannot even be parsed in production.
    expect(() =>
      parseEnvironment({
        ...testEnvironment(),
        ...production,
        ENABLE_DEV_SEED: 'true',
      }),
    ).toThrow('ENABLE_DEV_SEED');
    expect(() =>
      parseEnvironment({
        ...testEnvironment(),
        ...production,
        BOOTSTRAP_ADMIN_PASSWORD: 'admin123@',
      }),
    ).toThrow('BOOTSTRAP_ADMIN_PASSWORD');
    const provisioned = parseEnvironment({
      ...testEnvironment(),
      ...production,
      BOOTSTRAP_ADMIN_EMAIL: 'bootstrap@example.test',
      BOOTSTRAP_ADMIN_PASSWORD: 'A-Long-Production-Secret-42',
    });
    expect(await seedBootstrapAdmin(source, provisioned)).toBe('created');
    expect(
      await verify(
        (await bootstrapUser())!.passwordHash!,
        'A-Long-Production-Secret-42',
      ),
    ).toBe(true);
  });
});
