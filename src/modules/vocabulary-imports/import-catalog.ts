import { In, IsNull, type EntityManager } from 'typeorm';
import { RecordStatus } from '../../database/entities/enums.js';
import {
  VocabularyCategory,
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import { KEY_SEPARATOR, senseKey } from '../vocabulary/vocabulary-input.js';
import { CategoryLookup } from './import-row-validator.js';
import type {
  Catalog,
  ExistingEntry,
  ExistingSense,
} from './import-planner.js';

/** Keeps IN lists bounded (spec §38.2). */
export const CHUNK = 500;

export function chunks<T>(items: T[], size = CHUNK): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    result.push(items.slice(index, index + size));
  return result;
}

export async function loadCategoryLookup(
  manager: EntityManager,
): Promise<CategoryLookup> {
  const categories = await manager.getRepository(VocabularyCategory).find({
    // Archived categories are known (to report them precisely) but never assignable.
    select: { id: true, name: true, slug: true, status: true },
    take: 5000,
  });
  return new CategoryLookup(categories);
}

/**
 * Existing entries for the batch's words, with their ACTIVE senses/examples/links.
 * `lock` takes row locks on the entries (ordered by id) for the confirmation transaction.
 */
export async function loadCatalog(
  manager: EntityManager,
  entryKeys: string[],
  lock = false,
): Promise<Catalog> {
  const catalog: Catalog = new Map();
  const entryRows: VocabularyEntry[] = [];
  // Sorted before chunking so entry row locks are always taken in one global order.
  for (const part of chunks([...new Set(entryKeys)].sort()))
    entryRows.push(
      ...(await manager.getRepository(VocabularyEntry).find({
        where: { normalizedWord: In(part) },
        // Unique key => one global lock order across overlapping batches.
        order: { normalizedWord: 'ASC' },
        ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      })),
    );
  const bySense = new Map<string, ExistingSense>();
  const entryById = new Map<string, ExistingEntry>();
  for (const entry of entryRows) {
    const existing: ExistingEntry = {
      id: entry.id,
      word: entry.word,
      status: entry.status,
      maxSenseOrder: -1,
      senses: new Map(),
    };
    entryById.set(entry.id, existing);
    catalog.set(entry.normalizedWord, existing);
  }
  const live = entryRows.filter(
    (entry) => entry.status !== RecordStatus.ARCHIVED,
  );
  for (const part of chunks(live.map((entry) => entry.id))) {
    const senses = await manager.getRepository(VocabularySense).find({
      where: { entryId: In(part), archivedAt: IsNull() },
    });
    for (const sense of senses) {
      const entry = entryById.get(sense.entryId)!;
      const planned: ExistingSense = {
        id: sense.id,
        senseKey: senseKey(sense),
        ipaUS: sense.ipaUS,
        ipaUK: sense.ipaUK,
        cefrLevel: sense.cefrLevel,
        sortOrder: sense.sortOrder,
        maxExampleOrder: -1,
        exampleKeys: new Set(),
        categoryIds: new Set(),
      };
      entry.senses.set(planned.senseKey, planned);
      entry.maxSenseOrder = Math.max(entry.maxSenseOrder, sense.sortOrder);
      bySense.set(sense.id, planned);
    }
  }
  for (const part of chunks([...bySense.keys()])) {
    const examples = await manager.getRepository(VocabularyExample).find({
      where: { senseId: In(part), archivedAt: IsNull() },
    });
    for (const example of examples) {
      const sense = bySense.get(example.senseId)!;
      sense.exampleKeys.add(
        `${example.normalizedExampleEn}${KEY_SEPARATOR}${example.normalizedExampleVi}`,
      );
      sense.maxExampleOrder = Math.max(
        sense.maxExampleOrder,
        example.sortOrder,
      );
    }
    const links = await manager
      .getRepository(VocabularySenseCategory)
      .find({ where: { senseId: In(part) } });
    for (const link of links)
      bySense.get(link.senseId)!.categoryIds.add(link.categoryId);
  }
  return catalog;
}
