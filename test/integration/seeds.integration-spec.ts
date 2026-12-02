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
import {
  seedCategories,
  DEFAULT_CATEGORIES,
} from '../../src/database/seeds/seed-categories.js';
import {
  DEV_SAMPLE_ADMIN,
  seedDevFixtures,
} from '../../src/database/seeds/seed-dev-fixtures.js';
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

  it('seeds the 12 default categories once and leaves edits alone', async () => {
    expect(await seedCategories(source)).toBe(12);
    expect(await seedCategories(source)).toBe(0);
    const names: Array<{ name: string }> = await source.query(
      'SELECT name FROM vocabulary_categories ORDER BY sort_order',
    );
    expect(names.map((row) => row.name)).toEqual([...DEFAULT_CATEGORIES]);
  });

  it('seeds optional fixtures (learners, sample admin, multi-sense vocabulary) idempotently', async () => {
    await seedCategories(source);
    await seedDevFixtures(source);
    const stats = async () => {
      const [row]: Array<Record<string, string>> = await source.query(
        `SELECT (SELECT count(*) FROM users) u, (SELECT count(*) FROM vocabulary_entries) e, (SELECT count(*) FROM vocabulary_senses) s, (SELECT count(*) FROM vocabulary_examples) x, (SELECT count(*) FROM vocabulary_sense_categories) l`,
      );
      return Object.values(row!).map(Number);
    };
    const first = await stats();
    expect(first[0]).toBe(6);
    expect(first[1]).toBe(8);
    expect(first[2]).toBeGreaterThan(8);
    await seedDevFixtures(source);
    expect(await stats()).toEqual(first);
    const learners = await source
      .getRepository(User)
      .findBy({ role: Role.LEARNER });
    expect(learners).toHaveLength(5);
    const sampleAdmin = await source
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.normalizedEmail = :email', { email: DEV_SAMPLE_ADMIN.email })
      .getOneOrFail();
    expect(
      await verify(sampleAdmin.passwordHash!, DEV_SAMPLE_ADMIN.password),
    ).toBe(true);
    const record: Array<{ ipa_us: string; part_of_speech: string }> =
      await source.query(
        `SELECT s.ipa_us, s.part_of_speech FROM vocabulary_senses s JOIN vocabulary_entries e ON e.id = s.entry_id WHERE e.normalized_word = 'record' ORDER BY s.sort_order`,
      );
    expect(record.map((row) => row.ipa_us)).toEqual([
      '/ˈrek.ərd/',
      '/rɪˈkɔːrd/',
    ]);
  });
});
