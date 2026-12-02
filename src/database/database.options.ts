import type { DataSourceOptions } from 'typeorm';
import { fileURLToPath } from 'node:url';
import type { Env } from '../config/env.schema.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { AuthSession } from './entities/auth-session.entity.js';
import { LoginAttempt } from './entities/login-attempt.entity.js';
import { User } from './entities/user.entity.js';
import {
  VocabularyImportBatch,
  VocabularyImportRow,
} from './entities/vocabulary-import.entities.js';
import {
  VocabularyCategory,
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from './entities/vocabulary.entities.js';

export const ENTITIES = [
  User,
  AuthSession,
  LoginAttempt,
  AuditLog,
  VocabularyCategory,
  VocabularyEntry,
  VocabularySense,
  VocabularyExample,
  VocabularySenseCategory,
  VocabularyImportBatch,
  VocabularyImportRow,
];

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
      fileURLToPath(
        new URL('./migrations/*{.js,.ts}', import.meta.url),
      ).replace(/\\/g, '/'),
    ],
  };
}
