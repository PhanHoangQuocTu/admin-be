import {
  collapseWhitespace,
  normalizeExampleEn,
  normalizeExampleVi,
  normalizeMeaning,
  normalizeWord,
} from '../../common/text/normalize.js';
import type { CefrLevel, PartOfSpeech } from '../../database/entities/enums.js';

/** Clean, normalized-ready input shared by CRUD create/update, import and fixtures. */
export interface ExampleInput {
  id?: string;
  exampleEn: string;
  exampleVi: string;
}

export interface SenseInput {
  id?: string;
  partOfSpeech: PartOfSpeech;
  ipaUS: string;
  ipaUK: string | null;
  meaningVi: string;
  cefrLevel: CefrLevel | null;
  usageNote: string | null;
  categoryIds: string[];
  examples: ExampleInput[];
}

export interface EntryInput {
  word: string;
  senses: SenseInput[];
}

/** Display text keeps the author's wording; only Unicode form and stray whitespace are cleaned. */
export const cleanText = (value: string): string => collapseWhitespace(value);
export const cleanNote = (value: string | null | undefined): string | null => {
  const trimmed = value?.normalize('NFC').trim();
  return trimmed ? trimmed : null;
};

/**
 * Key separator: a unit-separator control character, which cannot occur in validated text and,
 * unlike NUL, can be stored inside jsonb (staging rows persist these keys).
 */
export const KEY_SEPARATOR = String.fromCharCode(0x1f);

/** Identity of a Sense inside one Entry (spec §12.3). */
export const senseKey = (sense: {
  partOfSpeech: string;
  meaningVi: string;
}): string =>
  `${sense.partOfSpeech}${KEY_SEPARATOR}${normalizeMeaning(sense.meaningVi)}`;

/** Identity of an Example inside one Sense (spec §12.4). */
export const exampleKey = (example: {
  exampleEn: string;
  exampleVi: string;
}): string =>
  `${normalizeExampleEn(example.exampleEn)}${KEY_SEPARATOR}${normalizeExampleVi(example.exampleVi)}`;

export { normalizeWord };

/** Indexes of items whose key was already seen earlier in the list. */
export function duplicateIndexes<T>(
  items: T[],
  keyOf: (item: T) => string,
): number[] {
  const seen = new Set<string>();
  const duplicates: number[] = [];
  items.forEach((item, index) => {
    const key = keyOf(item);
    if (seen.has(key)) duplicates.push(index);
    else seen.add(key);
  });
  return duplicates;
}
