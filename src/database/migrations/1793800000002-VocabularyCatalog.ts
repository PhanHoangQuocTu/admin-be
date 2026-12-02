import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Entry → Sense → Example catalog plus topic categories (spec §9, §11).
 * Migrations are immutable snapshots: enum lists are inlined, never imported from src,
 * so a later enum change cannot rewrite history (and the file loads under any runner).
 */
const PART_OF_SPEECH =
  "'NOUN', 'VERB', 'ADJECTIVE', 'ADVERB', 'PRONOUN', 'PREPOSITION', 'CONJUNCTION', 'INTERJECTION', 'DETERMINER', 'AUXILIARY_VERB', 'OTHER'";
const CEFR = "'PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'";

export class VocabularyCatalog1793800000002 implements MigrationInterface {
  name = 'VocabularyCatalog1793800000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    const sql = (statement: string) => queryRunner.query(statement);
    const status = `status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')`;
    await sql(`CREATE TABLE vocabulary_categories (
      id uuid PRIMARY KEY,
      name varchar(100) NOT NULL,
      normalized_name varchar(100) NOT NULL,
      slug varchar(120) NOT NULL,
      description text NULL,
      status varchar(10) NOT NULL DEFAULT 'ACTIVE',
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      archived_at timestamptz NULL,
      CONSTRAINT vocabulary_categories_slug_unique UNIQUE (slug),
      CONSTRAINT vocabulary_categories_normalized_name_unique UNIQUE (normalized_name),
      CONSTRAINT vocabulary_categories_status_valid CHECK (${status}),
      CONSTRAINT vocabulary_categories_sort_order_valid CHECK (sort_order >= 0),
      CONSTRAINT vocabulary_categories_archived_consistent CHECK ((status = 'ARCHIVED') = (archived_at IS NOT NULL))
    )`);
    await sql(
      'CREATE INDEX vocabulary_categories_status_idx ON vocabulary_categories(status)',
    );
    await sql(
      'CREATE INDEX vocabulary_categories_sort_order_idx ON vocabulary_categories(sort_order)',
    );

    await sql(`CREATE TABLE vocabulary_entries (
      id uuid PRIMARY KEY,
      word varchar(255) NOT NULL,
      normalized_word varchar(255) NOT NULL,
      status varchar(10) NOT NULL DEFAULT 'ACTIVE',
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      created_by uuid NULL REFERENCES users(id),
      updated_by uuid NULL REFERENCES users(id),
      archived_at timestamptz NULL,
      archived_by uuid NULL REFERENCES users(id),
      CONSTRAINT vocabulary_entries_normalized_word_unique UNIQUE (normalized_word),
      CONSTRAINT vocabulary_entries_status_valid CHECK (${status}),
      CONSTRAINT vocabulary_entries_version_valid CHECK (version >= 1),
      CONSTRAINT vocabulary_entries_archived_consistent CHECK ((status = 'ARCHIVED') = (archived_at IS NOT NULL))
    )`);
    await sql(
      'CREATE INDEX vocabulary_entries_status_idx ON vocabulary_entries(status)',
    );
    await sql(
      'CREATE INDEX vocabulary_entries_updated_at_idx ON vocabulary_entries(updated_at)',
    );

    await sql(`CREATE TABLE vocabulary_senses (
      id uuid PRIMARY KEY,
      entry_id uuid NOT NULL,
      part_of_speech varchar(20) NOT NULL,
      ipa_us varchar(255) NOT NULL,
      ipa_uk varchar(255) NULL,
      meaning_vi varchar(1000) NOT NULL,
      normalized_meaning_vi varchar(1000) NOT NULL,
      cefr_level varchar(10) NULL,
      usage_note text NULL,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      archived_at timestamptz NULL,
      CONSTRAINT vocabulary_senses_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES vocabulary_entries(id) ON DELETE RESTRICT,
      CONSTRAINT vocabulary_senses_part_of_speech_valid CHECK (part_of_speech IN (${PART_OF_SPEECH})),
      CONSTRAINT vocabulary_senses_cefr_level_valid CHECK (cefr_level IS NULL OR cefr_level IN (${CEFR})),
      CONSTRAINT vocabulary_senses_sort_order_valid CHECK (sort_order >= 0)
    )`);
    await sql(
      'CREATE INDEX vocabulary_senses_entry_idx ON vocabulary_senses(entry_id)',
    );
    await sql(
      'CREATE INDEX vocabulary_senses_part_of_speech_idx ON vocabulary_senses(part_of_speech)',
    );
    await sql(
      'CREATE INDEX vocabulary_senses_cefr_level_idx ON vocabulary_senses(cefr_level)',
    );
    // Hash index: a btree entry over a 1000-char Vietnamese string can exceed the 2704-byte limit.
    await sql(
      'CREATE INDEX vocabulary_senses_normalized_meaning_idx ON vocabulary_senses USING hash (normalized_meaning_vi)',
    );
    // Partial (archived rows free their identity) and md5-based so long text never exceeds the
    // btree tuple size limit.
    await sql(
      'CREATE UNIQUE INDEX vocabulary_senses_identity_unique ON vocabulary_senses(entry_id, part_of_speech, md5(normalized_meaning_vi)) WHERE archived_at IS NULL',
    );

    await sql(`CREATE TABLE vocabulary_examples (
      id uuid PRIMARY KEY,
      sense_id uuid NOT NULL,
      example_en varchar(2000) NOT NULL,
      example_vi varchar(2000) NOT NULL,
      normalized_example_en varchar(2000) NOT NULL,
      normalized_example_vi varchar(2000) NOT NULL,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      archived_at timestamptz NULL,
      CONSTRAINT vocabulary_examples_sense_id_fkey FOREIGN KEY (sense_id) REFERENCES vocabulary_senses(id) ON DELETE RESTRICT,
      CONSTRAINT vocabulary_examples_sort_order_valid CHECK (sort_order >= 0)
    )`);
    await sql(
      'CREATE INDEX vocabulary_examples_sense_idx ON vocabulary_examples(sense_id)',
    );
    await sql(
      'CREATE UNIQUE INDEX vocabulary_examples_identity_unique ON vocabulary_examples(sense_id, md5(normalized_example_en), md5(normalized_example_vi)) WHERE archived_at IS NULL',
    );

    await sql(`CREATE TABLE vocabulary_sense_categories (
      sense_id uuid NOT NULL REFERENCES vocabulary_senses(id) ON DELETE RESTRICT,
      category_id uuid NOT NULL REFERENCES vocabulary_categories(id) ON DELETE RESTRICT,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (sense_id, category_id)
    )`);
    await sql(
      'CREATE INDEX vocabulary_sense_categories_category_idx ON vocabulary_sense_categories(category_id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      'vocabulary_sense_categories',
      'vocabulary_examples',
      'vocabulary_senses',
      'vocabulary_entries',
      'vocabulary_categories',
    ])
      await queryRunner.query(`DROP TABLE ${table}`);
  }
}
