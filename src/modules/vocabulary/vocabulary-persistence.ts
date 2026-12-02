import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import {
  normalizeExampleEn,
  normalizeExampleVi,
  normalizeMeaning,
  normalizeWord,
} from '../../common/text/normalize.js';
import type { RecordStatus } from '../../database/entities/enums.js';
import {
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import type { ExampleInput, SenseInput } from './vocabulary-input.js';

/**
 * Framework-free write primitives: the single place that turns display text into the
 * normalized columns. Used by the CRUD service, the import confirmation and dev fixtures,
 * so every path applies the same normalization and constraints.
 */

export interface InsertedSense {
  senseId: string;
  exampleIds: string[];
}

export async function insertEntry(
  manager: EntityManager,
  word: string,
  status: RecordStatus,
  actorId: string | null,
): Promise<string> {
  const id = randomUUID();
  await manager.insert(VocabularyEntry, {
    id,
    word,
    normalizedWord: normalizeWord(word),
    status,
    version: 1,
    createdBy: actorId,
    updatedBy: actorId,
    archivedAt: null,
    archivedBy: null,
  });
  return id;
}

export async function insertExamples(
  manager: EntityManager,
  senseId: string,
  examples: ExampleInput[],
  startOrder = 0,
): Promise<string[]> {
  if (examples.length === 0) return [];
  const rows = examples.map((example, index) => ({
    id: randomUUID(),
    senseId,
    exampleEn: example.exampleEn,
    exampleVi: example.exampleVi,
    normalizedExampleEn: normalizeExampleEn(example.exampleEn),
    normalizedExampleVi: normalizeExampleVi(example.exampleVi),
    sortOrder: startOrder + index,
    archivedAt: null,
  }));
  await manager.insert(VocabularyExample, rows);
  return rows.map((row) => row.id);
}

export async function linkCategories(
  manager: EntityManager,
  senseId: string,
  categoryIds: string[],
): Promise<void> {
  if (categoryIds.length === 0) return;
  await manager.insert(
    VocabularySenseCategory,
    categoryIds.map((categoryId) => ({ senseId, categoryId })),
  );
}

export async function insertSense(
  manager: EntityManager,
  entryId: string,
  sense: SenseInput,
  sortOrder: number,
): Promise<InsertedSense> {
  const senseId = randomUUID();
  await manager.insert(VocabularySense, {
    id: senseId,
    entryId,
    partOfSpeech: sense.partOfSpeech,
    ipaUS: sense.ipaUS,
    ipaUK: sense.ipaUK,
    meaningVi: sense.meaningVi,
    normalizedMeaningVi: normalizeMeaning(sense.meaningVi),
    cefrLevel: sense.cefrLevel,
    usageNote: sense.usageNote,
    sortOrder,
    archivedAt: null,
  });
  await linkCategories(manager, senseId, sense.categoryIds);
  const exampleIds = await insertExamples(manager, senseId, sense.examples);
  return { senseId, exampleIds };
}

/** Whole aggregate in the caller's transaction (all-or-nothing). */
export async function insertEntryAggregate(
  manager: EntityManager,
  input: { word: string; status: RecordStatus; senses: SenseInput[] },
  actorId: string | null,
): Promise<{ entryId: string; senses: InsertedSense[] }> {
  const entryId = await insertEntry(manager, input.word, input.status, actorId);
  const senses: InsertedSense[] = [];
  for (const [index, sense] of input.senses.entries())
    senses.push(await insertSense(manager, entryId, sense, index));
  return { entryId, senses };
}
