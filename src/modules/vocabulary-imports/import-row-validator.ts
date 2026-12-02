import {
  collapseWhitespace,
  hasControlCharacters,
  normalizeName,
} from '../../common/text/normalize.js';
import {
  CefrLevel,
  PartOfSpeech,
  RecordStatus,
} from '../../database/entities/enums.js';
import type { ImportFinding } from '../../database/entities/vocabulary-import.entities.js';
import { CATEGORY_SEPARATOR, type ImportColumn } from './import-columns.js';
import {
  exampleKey,
  senseKey,
  normalizeWord,
} from '../vocabulary/vocabulary-input.js';

/** target column → source header (null/absent = unmapped). */
export type ResolvedMapping = Partial<Record<ImportColumn, string | null>>;

export interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  status: RecordStatus;
}

/** Name/slug lookup, matched with the same normalization as the category catalog. */
export class CategoryLookup {
  private readonly byKey = new Map<string, CategoryOption>();
  constructor(categories: Iterable<CategoryOption>) {
    for (const category of categories) {
      this.byKey.set(normalizeName(category.name), category);
      this.byKey.set(category.slug.toLowerCase(), category);
    }
  }
  find(text: string): CategoryOption | undefined {
    return (
      this.byKey.get(normalizeName(text)) ??
      this.byKey.get(text.trim().toLowerCase())
    );
  }
}

/** The validated, normalized projection of one data row (stored on the staging row). */
export interface NormalizedRow {
  word: string;
  entryKey: string;
  ipaUS: string;
  ipaUK: string | null;
  partOfSpeech: PartOfSpeech;
  meaningVi: string;
  senseKey: string;
  cefrLevel: CefrLevel | null;
  categoryIds: string[];
  usageNote: string | null;
  exampleEn: string;
  exampleVi: string;
  exampleKey: string;
  /** Entry status requested by the file; null when the cell is blank. */
  status: RecordStatus | null;
}

export interface RowValidation {
  row: NormalizedRow | null;
  findings: ImportFinding[];
}

const POS_VALUES = Object.values(PartOfSpeech);
const CEFR_VALUES = Object.values(CefrLevel);
const IMPORTABLE_STATUS = [RecordStatus.ACTIVE, RecordStatus.INACTIVE];

/** Levenshtein distance, used only to *suggest* a correction (never applied silently). */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j]!;
      row[j] = Math.min(
        row[j]! + 1,
        row[j - 1]! + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return row[b.length]!;
}

export function suggestValue(
  input: string,
  allowed: readonly string[],
): string | null {
  const lowered = input.toLowerCase();
  let best: { value: string; score: number } | null = null;
  for (const value of allowed) {
    const score = distance(lowered, value.toLowerCase());
    if (score <= 2 && (best === null || score < best.score))
      best = { value, score };
  }
  return best?.value ?? null;
}

/** `part_of_speech` accepts the canonical values in any casing; spaces/hyphens become `_`. */
export function parsePartOfSpeech(raw: string): PartOfSpeech | null {
  const key = raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return POS_VALUES.find((value) => value === key) ?? null;
}

export function parseCefr(raw: string): CefrLevel | null | undefined {
  const text = raw.trim();
  if (text === '') return null;
  const key = text.toUpperCase().replace(/[\s-]+/g, '_');
  return CEFR_VALUES.find((value) => value === key);
}

const LIMITS = {
  word: 255,
  ipa: 255,
  meaning: 1000,
  example: 2000,
  usageNote: 2000,
} as const;

/**
 * Field-level validation of one staged row (no database access, no side effects).
 * Returns every finding at once so the admin can fix a row in one pass.
 */
export function validateRow(
  rowNumber: number,
  raw: Record<string, string>,
  mapping: ResolvedMapping,
  categories: CategoryLookup,
): RowValidation {
  const findings: ImportFinding[] = [];
  const cell = (column: ImportColumn): string => {
    const header = mapping[column];
    return header ? (raw[header] ?? '') : '';
  };
  const add = (
    field: ImportColumn,
    code: string,
    message: string,
    suggestedValue?: string | null,
  ) =>
    findings.push({
      rowNumber,
      field,
      code,
      message,
      originalValue: cell(field).slice(0, 200) || null,
      suggestedValue: suggestedValue ?? null,
    });

  const text = (
    column: ImportColumn,
    label: string,
    max: number,
    required: boolean,
  ): string => {
    const value = collapseWhitespace(cell(column));
    if (value === '') {
      if (required)
        add(column, 'REQUIRED_FIELD', `${label} không được để trống.`);
    } else if (value.length > max)
      add(column, 'VALUE_TOO_LONG', `${label} vượt quá ${max} ký tự.`);
    else if (hasControlCharacters(value))
      add(
        column,
        'INVALID_CHARACTERS',
        `${label} chứa ký tự điều khiển không hợp lệ.`,
      );
    return value;
  };

  const word = text('word', 'Từ tiếng Anh', LIMITS.word, true);
  const ipaUS = text('ipa_us', 'Phiên âm IPA (Mỹ)', LIMITS.ipa, true);
  const ipaUK = text('ipa_uk', 'Phiên âm IPA (Anh)', LIMITS.ipa, false);
  const meaningVi = text(
    'meaning_vi',
    'Nghĩa tiếng Việt',
    LIMITS.meaning,
    true,
  );
  const exampleEn = text(
    'example_en',
    'Câu ví dụ tiếng Anh',
    LIMITS.example,
    true,
  );
  const exampleVi = text(
    'example_vi',
    'Bản dịch tiếng Việt',
    LIMITS.example,
    true,
  );
  const usageNote = cell('usage_note').normalize('NFC').trim();
  if (usageNote.length > LIMITS.usageNote)
    add(
      'usage_note',
      'VALUE_TOO_LONG',
      `Ghi chú sử dụng vượt quá ${LIMITS.usageNote} ký tự.`,
    );

  let partOfSpeech: PartOfSpeech | null = null;
  const posRaw = cell('part_of_speech').trim();
  if (posRaw === '')
    add('part_of_speech', 'REQUIRED_FIELD', 'Loại từ không được để trống.');
  else {
    partOfSpeech = parsePartOfSpeech(posRaw);
    if (!partOfSpeech)
      add(
        'part_of_speech',
        'INVALID_PART_OF_SPEECH',
        `Loại từ '${posRaw}' không hợp lệ.`,
        suggestValue(
          posRaw,
          POS_VALUES.map((value) => value.toLowerCase()),
        ),
      );
  }

  const cefrRaw = cell('cefr_level').trim();
  const cefr = parseCefr(cefrRaw);
  if (cefr === undefined)
    add(
      'cefr_level',
      'INVALID_CEFR_LEVEL',
      'Trình độ CEFR không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.',
      suggestValue(cefrRaw, CEFR_VALUES),
    );

  const statusRaw = cell('status').trim();
  let status: RecordStatus | null = null;
  if (statusRaw !== '') {
    const match = IMPORTABLE_STATUS.find(
      (value) => value === statusRaw.toUpperCase(),
    );
    if (match) status = match;
    else
      add(
        'status',
        'INVALID_STATUS',
        `Trạng thái '${statusRaw}' không hợp lệ. Chỉ chấp nhận ACTIVE hoặc INACTIVE.`,
        suggestValue(statusRaw, IMPORTABLE_STATUS),
      );
  }

  // Categories: split on "|", trim, drop empty segments, dedupe; unknown/inactive rejected.
  const categoryIds: string[] = [];
  const seenCategories = new Set<string>();
  for (const part of cell('categories').split(CATEGORY_SEPARATOR)) {
    const name = collapseWhitespace(part);
    if (name === '') continue;
    const found = categories.find(name);
    if (!found) {
      add(
        'categories',
        'UNKNOWN_CATEGORY',
        `Chủ đề '${name}' chưa tồn tại trong hệ thống.`,
      );
      continue;
    }
    if (found.status !== RecordStatus.ACTIVE) {
      add(
        'categories',
        'CATEGORY_INACTIVE',
        `Chủ đề '${found.name}' đang không hoạt động nên không thể gán mới.`,
      );
      continue;
    }
    if (!seenCategories.has(found.id)) {
      seenCategories.add(found.id);
      categoryIds.push(found.id);
    }
  }

  if (findings.length > 0 || !partOfSpeech || cefr === undefined)
    return { row: null, findings };
  return {
    findings,
    row: {
      word,
      entryKey: normalizeWord(word),
      ipaUS,
      ipaUK: ipaUK || null,
      partOfSpeech,
      meaningVi,
      senseKey: senseKey({ partOfSpeech, meaningVi }),
      cefrLevel: cefr,
      categoryIds,
      usageNote: usageNote || null,
      exampleEn,
      exampleVi,
      exampleKey: exampleKey({ exampleEn, exampleVi }),
      status,
    },
  };
}
