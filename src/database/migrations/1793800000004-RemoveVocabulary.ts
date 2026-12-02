import type { MigrationInterface, QueryRunner } from 'typeorm';
import { VocabularyCatalog1793800000002 } from './1793800000002-VocabularyCatalog.js';
import { VocabularyImports1793800000003 } from './1793800000003-VocabularyImports.js';

const tables = [
  'vocabulary_import_rows',
  'vocabulary_import_batches',
  'vocabulary_sense_categories',
  'vocabulary_examples',
  'vocabulary_senses',
  'vocabulary_entries',
  'vocabulary_categories',
];

export class RemoveVocabulary1793800000004 implements MigrationInterface {
  name = 'RemoveVocabulary1793800000004';

  async up(queryRunner: QueryRunner): Promise<void> {
    const names = tables.join(', ');
    await queryRunner.query(`LOCK TABLE ${names} IN ACCESS EXCLUSIVE MODE`);
    for (const table of tables) {
      const rows: unknown[] = await queryRunner.query(
        `SELECT 1 FROM ${table} LIMIT 1`,
      );
      if (rows.length)
        throw new Error(
          `Cannot remove ${table}: export and review its records before removing legacy tables.`,
        );
    }
    await queryRunner.query(`DROP TABLE ${names} RESTRICT`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await new VocabularyCatalog1793800000002().up(queryRunner);
    await new VocabularyImports1793800000003().up(queryRunner);
  }
}
