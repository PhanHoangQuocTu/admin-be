import type { DataSourceOptions } from 'typeorm';
import type { Env } from '../config/env.schema.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { AuthSession } from './entities/auth-session.entity.js';
import { LoginAttempt } from './entities/login-attempt.entity.js';
import { User } from './entities/user.entity.js';
import { CreateUsersAndSessions1793700000000 } from './migrations/1793700000000-CreateUsersAndSessions.js';
import { AdminAuthFoundation1793800000000 } from './migrations/1793800000000-AdminAuthFoundation.js';
import { AuditAndLoginAttempts1793800000001 } from './migrations/1793800000001-AuditAndLoginAttempts.js';
import { VocabularyCatalog1793800000002 } from './migrations/1793800000002-VocabularyCatalog.js';
import { VocabularyImports1793800000003 } from './migrations/1793800000003-VocabularyImports.js';
import { RemoveVocabulary1793800000004 } from './migrations/1793800000004-RemoveVocabulary.js';
import { IndexAuditBulkTargets1793800000005 } from './migrations/1793800000005-IndexAuditBulkTargets.js';
export const ENTITIES = [User, AuthSession, LoginAttempt, AuditLog];

export function databaseOptions(env: Env): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    ssl: env.DB_SSL ? { rejectUnauthorized: true } : false,
    poolSize: env.DB_POOL_SIZE,
    connectTimeoutMS: 5000,
    extra: {
      statement_timeout: 10000,
      idle_in_transaction_session_timeout: 10000,
    },
    synchronize: false,
    migrationsRun: false,
    logging: false,
    entities: ENTITIES,
    migrations: [
      CreateUsersAndSessions1793700000000,
      AdminAuthFoundation1793800000000,
      AuditAndLoginAttempts1793800000001,
      VocabularyCatalog1793800000002,
      VocabularyImports1793800000003,
      RemoveVocabulary1793800000004,
      IndexAuditBulkTargets1793800000005,
    ],
  };
}
