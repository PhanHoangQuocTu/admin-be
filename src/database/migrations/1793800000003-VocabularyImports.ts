import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Inlined enum lists: migrations are immutable snapshots independent of src enums. */
const BATCH_STATUS =
  "'UPLOADED', 'MAPPED', 'VALIDATED', 'IMPORTING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'EXPIRED'";
const FILE_TYPE = "'CSV', 'XLSX'";
const ROW_STATUS =
  "'PENDING', 'VALID', 'INVALID', 'DUPLICATE', 'WARNING', 'CONFLICT'";
const ROW_RESULT = "'IMPORTED', 'SKIPPED', 'FAILED'";

export class VocabularyImports1793800000003 implements MigrationInterface {
  name = 'VocabularyImports1793800000003';

  async up(queryRunner: QueryRunner): Promise<void> {
    const sql = (statement: string) => queryRunner.query(statement);
    await sql(`CREATE TABLE vocabulary_import_batches (
      id uuid PRIMARY KEY,
      file_name varchar(255) NOT NULL,
      file_type varchar(10) NOT NULL,
      file_size integer NOT NULL,
      file_hash varchar(64) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'UPLOADED',
      sheet_name varchar(255) NULL,
      detected_columns jsonb NOT NULL DEFAULT '[]',
      suggested_mapping jsonb NOT NULL DEFAULT '{}',
      mapping jsonb NULL,
      total_rows integer NOT NULL DEFAULT 0,
      validation_summary jsonb NULL,
      result jsonb NULL,
      created_by uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      validated_at timestamptz NULL,
      confirmed_at timestamptz NULL,
      started_at timestamptz NULL,
      completed_at timestamptz NULL,
      CONSTRAINT vocabulary_import_batches_status_valid CHECK (status IN (${BATCH_STATUS})),
      CONSTRAINT vocabulary_import_batches_file_type_valid CHECK (file_type IN (${FILE_TYPE}))
    )`);
    await sql(
      'CREATE INDEX vocabulary_import_batches_status_idx ON vocabulary_import_batches(status)',
    );
    await sql(
      'CREATE INDEX vocabulary_import_batches_created_at_idx ON vocabulary_import_batches(created_at)',
    );
    await sql(
      'CREATE INDEX vocabulary_import_batches_created_by_idx ON vocabulary_import_batches(created_by)',
    );
    await sql(
      'CREATE INDEX vocabulary_import_batches_expires_at_idx ON vocabulary_import_batches(expires_at)',
    );

    // CASCADE only removes staging rows when an expired batch's detail is cleaned up.
    await sql(`CREATE TABLE vocabulary_import_rows (
      id uuid PRIMARY KEY,
      batch_id uuid NOT NULL REFERENCES vocabulary_import_batches(id) ON DELETE CASCADE,
      row_number integer NOT NULL,
      raw jsonb NOT NULL,
      word varchar(255) NULL,
      status varchar(12) NOT NULL DEFAULT 'PENDING',
      findings jsonb NOT NULL DEFAULT '[]',
      normalized jsonb NULL,
      result_status varchar(10) NULL,
      result_message text NULL,
      result_entry_id uuid NULL,
      result_sense_id uuid NULL,
      result_example_id uuid NULL,
      CONSTRAINT vocabulary_import_rows_batch_row_unique UNIQUE (batch_id, row_number),
      CONSTRAINT vocabulary_import_rows_status_valid CHECK (status IN (${ROW_STATUS})),
      CONSTRAINT vocabulary_import_rows_result_valid CHECK (result_status IS NULL OR result_status IN (${ROW_RESULT}))
    )`);
    await sql(
      'CREATE INDEX vocabulary_import_rows_batch_status_idx ON vocabulary_import_rows(batch_id, status)',
    );
    await sql(
      'CREATE INDEX vocabulary_import_rows_batch_word_idx ON vocabulary_import_rows(batch_id, word)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE vocabulary_import_rows');
    await queryRunner.query('DROP TABLE vocabulary_import_batches');
  }
}
