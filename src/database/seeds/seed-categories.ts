import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { normalizeName, slugify } from '../../common/text/normalize.js';
import { RecordStatus } from '../entities/enums.js';
import { VocabularyCategory } from '../entities/vocabulary.entities.js';

/** Topic categories only; grammatical types are PartOfSpeech, never categories (spec §18.6). */
export const DEFAULT_CATEGORIES = [
  'Daily Life',
  'Family & Relationships',
  'Food & Drink',
  'Travel & Transportation',
  'Education',
  'Work & Business',
  'Health & Body',
  'Shopping & Money',
  'Technology',
  'Nature & Environment',
  'Entertainment & Culture',
  'Communication',
] as const;

/** Inserts missing categories; existing rows (even edited or archived) are left untouched. */
export async function seedCategories(
  source: DataSource,
  log: (message: string) => void = () => undefined,
): Promise<number> {
  let created = 0;
  for (const [index, name] of DEFAULT_CATEGORIES.entries()) {
    const result = await source
      .createQueryBuilder()
      .insert()
      .into(VocabularyCategory)
      .values({
        id: randomUUID(),
        name,
        normalizedName: normalizeName(name),
        slug: slugify(name),
        description: null,
        status: RecordStatus.ACTIVE,
        sortOrder: index + 1,
      })
      .orIgnore()
      .returning('id')
      .execute();
    if ((result.raw as unknown[]).length > 0) created += 1;
  }
  log(
    `Categories seeded: ${created} created, ${DEFAULT_CATEGORIES.length - created} already present.`,
  );
  return created;
}
