/** Stable template columns (spec §21.3) and header aliases for external files (§24). */

export const IMPORT_COLUMNS = [
  'word',
  'ipa_us',
  'ipa_uk',
  'part_of_speech',
  'meaning_vi',
  'cefr_level',
  'categories',
  'usage_note',
  'example_en',
  'example_vi',
  'status',
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

export const REQUIRED_COLUMNS: readonly ImportColumn[] = [
  'word',
  'ipa_us',
  'part_of_speech',
  'meaning_vi',
  'example_en',
  'example_vi',
];

export const OPTIONAL_COLUMNS: readonly ImportColumn[] = IMPORT_COLUMNS.filter(
  (column) => !REQUIRED_COLUMNS.includes(column),
);

export const isImportColumn = (value: string): value is ImportColumn =>
  (IMPORT_COLUMNS as readonly string[]).includes(value);

/** Separator of multiple category names inside one cell. */
export const CATEGORY_SEPARATOR = '|';

/**
 * Header aliases accepted when auto-suggesting a mapping for non-template files.
 * Compared after lowercasing and stripping every non-alphanumeric character, so
 * "IPA (US)", "ipa_us" and "IPA US" are the same header. Never used silently for
 * values (only for suggesting column mapping, which the admin confirms).
 */
export const HEADER_ALIASES: Record<ImportColumn, readonly string[]> = {
  word: ['word', 'headword', 'english', 'englishword', 'tuvung', 'tutienganh'],
  ipa_us: ['ipaus', 'ipa', 'ipaamerican', 'phienammy', 'usipa'],
  ipa_uk: ['ipauk', 'ipabritish', 'phienamanh', 'ukipa'],
  part_of_speech: ['partofspeech', 'pos', 'wordtype', 'loaitu', 'type'],
  meaning_vi: [
    'meaningvi',
    'meaning',
    'vietnamese',
    'vietnamesemeaning',
    'nghia',
    'nghiatiengviet',
  ],
  cefr_level: ['cefrlevel', 'cefr', 'level'],
  categories: ['categories', 'category', 'topic', 'topics', 'chude'],
  usage_note: ['usagenote', 'note', 'notes', 'ghichu'],
  example_en: ['exampleen', 'example', 'englishexample', 'vidu', 'viduanh'],
  example_vi: [
    'examplevi',
    'vietnameseexample',
    'translation',
    'bandich',
    'viduviet',
  ],
  status: ['status', 'trangthai'],
};

const squash = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** target → source header, for headers that identically/aliased match a target. */
export function suggestMapping(
  headers: string[],
): Record<ImportColumn, string | null> {
  const mapping = Object.fromEntries(
    IMPORT_COLUMNS.map((column) => [column, null]),
  ) as Record<ImportColumn, string | null>;
  const used = new Set<string>();
  // Exact template keys win, then aliases; each source header is used at most once.
  for (const pass of ['exact', 'alias'] as const)
    for (const column of IMPORT_COLUMNS) {
      if (mapping[column] !== null) continue;
      const found = headers.find((header) => {
        if (used.has(header)) return false;
        const key = squash(header);
        return pass === 'exact'
          ? key === squash(column)
          : HEADER_ALIASES[column].some((alias) => squash(alias) === key);
      });
      if (found !== undefined) {
        mapping[column] = found;
        used.add(found);
      }
    }
  return mapping;
}
