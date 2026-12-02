import {
  CefrLevel,
  ImportBatchStatus,
  ImportRowStatus,
  PartOfSpeech,
  RecordStatus,
} from '../../database/entities/enums.js';
import { suggestMapping } from './import-columns.js';
import { planImport, type Catalog, type PlanInput } from './import-planner.js';
import {
  CategoryLookup,
  parseCefr,
  parsePartOfSpeech,
  suggestValue,
  validateRow,
  type NormalizedRow,
} from './import-row-validator.js';
import {
  isTerminal,
  nextAllowedOperation,
  nextStatus,
} from './import-status.js';
import {
  KEY_SEPARATOR,
  exampleKey,
  senseKey,
} from '../vocabulary/vocabulary-input.js';
import { normalizeWord } from '../../common/text/normalize.js';

const norm = (
  over: Partial<NormalizedRow> & { word: string },
): NormalizedRow => {
  const partOfSpeech = over.partOfSpeech ?? PartOfSpeech.NOUN;
  const meaningVi = over.meaningVi ?? 'Quyển sách';
  const exampleEn = over.exampleEn ?? 'I read a book.';
  const exampleVi = over.exampleVi ?? 'Tôi đọc sách.';
  return {
    ipaUS: '/bʊk/',
    ipaUK: null,
    cefrLevel: null,
    categoryIds: [],
    usageNote: null,
    status: null,
    ...over,
    entryKey: normalizeWord(over.word),
    partOfSpeech,
    meaningVi,
    senseKey: senseKey({ partOfSpeech, meaningVi }),
    exampleEn,
    exampleVi,
    exampleKey: exampleKey({ exampleEn, exampleVi }),
  };
};
const input = (rowNumber: number, row: NormalizedRow | null): PlanInput => ({
  rowNumber,
  row,
  findings: row
    ? []
    : [{ rowNumber, field: 'word', code: 'REQUIRED_FIELD', message: 'x' }],
});

describe('import planner: grouping and counts (spec §25.9, §25.13)', () => {
  it('groups book noun x2 + verb x1 into 1 entry, 2 senses, 3 examples', () => {
    const plan = planImport(
      [
        input(
          2,
          norm({ word: 'book', exampleEn: 'Example A.', exampleVi: 'A.' }),
        ),
        input(
          3,
          norm({ word: 'book', exampleEn: 'Example B.', exampleVi: 'B.' }),
        ),
        input(
          4,
          norm({
            word: 'book',
            partOfSpeech: PartOfSpeech.VERB,
            meaningVi: 'đặt chỗ',
            exampleEn: 'Example C.',
            exampleVi: 'C.',
          }),
        ),
      ],
      new Map(),
    );
    expect(plan.counts).toMatchObject({
      totalRows: 3,
      validRows: 3,
      newEntries: 1,
      newSenses: 2,
      newExamples: 3,
      invalidRows: 0,
    });
    expect(plan.entries).toHaveLength(1);
    expect(
      plan.entries[0]!.senses.map((sense) => sense.examples.length),
    ).toEqual([2, 1]);
    expect(plan.rows.map((row) => row.action)).toEqual([
      'NEW_ENTRY',
      'NEW_EXAMPLE',
      'NEW_SENSE',
    ]);
  });

  it('keeps row counts and entity counts distinct and treats invalid rows separately', () => {
    const plan = planImport(
      [
        input(2, norm({ word: 'apple' })),
        input(3, null),
        input(
          4,
          norm({ word: 'apple', exampleEn: 'Second.', exampleVi: 'Hai.' }),
        ),
      ],
      new Map(),
    );
    expect(plan.counts).toMatchObject({
      totalRows: 3,
      validRows: 2,
      invalidRows: 1,
      newEntries: 1,
      newSenses: 1,
      newExamples: 2,
    });
    expect(plan.rows[1]).toMatchObject({
      status: ImportRowStatus.INVALID,
      action: 'NONE',
    });
  });

  it('marks a repeated example inside the file as DUPLICATE and imports it once', () => {
    const plan = planImport(
      [input(2, norm({ word: 'tea' })), input(3, norm({ word: 'TEA' }))],
      new Map(),
    );
    expect(plan.rows.map((row) => row.status)).toEqual([
      ImportRowStatus.VALID,
      ImportRowStatus.DUPLICATE,
    ]);
    expect(plan.rows[1]!.findings[0]).toMatchObject({
      code: 'IMPORT_DUPLICATE_ROW',
    });
    expect(plan.counts).toMatchObject({ duplicateRows: 1, newExamples: 1 });
  });

  it('merges categories of rows of one sense and ignores blank optional values (no clearing)', () => {
    const plan = planImport(
      [
        input(
          2,
          norm({
            word: 'run',
            categoryIds: ['c1'],
            cefrLevel: CefrLevel.A1,
            exampleEn: 'One.',
            exampleVi: '1',
          }),
        ),
        input(
          3,
          norm({
            word: 'run',
            categoryIds: ['c2'],
            cefrLevel: null,
            ipaUK: '/rʌn/',
            exampleEn: 'Two.',
            exampleVi: '2',
          }),
        ),
      ],
      new Map(),
    );
    const sense = plan.entries[0]!.senses[0]!;
    expect(sense.categoryIds.sort()).toEqual(['c1', 'c2']);
    expect(sense).toMatchObject({ cefrLevel: CefrLevel.A1, ipaUK: '/rʌn/' });
  });
});

describe('import planner: conflicts inside one group (deterministic, never arbitrary)', () => {
  it.each([
    ['IPA US', { ipaUS: '/other/' }, 'IPA_CONFLICT'],
    ['CEFR', { cefrLevel: CefrLevel.B2 }, 'CEFR_CONFLICT'],
    ['usage note', { usageNote: 'different' }, 'USAGE_NOTE_CONFLICT'],
  ])(
    'flags conflicting %s across rows of the same sense',
    (_name, override, code) => {
      const plan = planImport(
        [
          input(
            2,
            norm({
              word: 'draw',
              cefrLevel: CefrLevel.A1,
              usageNote: 'note',
              exampleEn: 'One.',
              exampleVi: '1',
            }),
          ),
          input(
            3,
            norm({
              word: 'draw',
              ...override,
              exampleEn: 'Two.',
              exampleVi: '2',
            }),
          ),
        ],
        new Map(),
      );
      expect(
        plan.rows.every((row) => row.status === ImportRowStatus.CONFLICT),
      ).toBe(true);
      expect(
        plan.rows[0]!.findings.some((finding) => finding.code === code),
      ).toBe(true);
      expect(plan.entries).toEqual([]);
      expect(plan.counts).toMatchObject({
        conflictRows: 2,
        newEntries: 0,
        newExamples: 0,
      });
    },
  );

  it('flags conflicting requested entry status across rows', () => {
    const plan = planImport(
      [
        input(2, norm({ word: 'x', status: RecordStatus.ACTIVE })),
        input(
          3,
          norm({
            word: 'x',
            status: RecordStatus.INACTIVE,
            exampleEn: 'b',
            exampleVi: 'b',
          }),
        ),
      ],
      new Map(),
    );
    expect(plan.rows.map((row) => row.findings[0]?.code)).toEqual([
      'STATUS_CONFLICT',
      'STATUS_CONFLICT',
    ]);
  });

  it('skips only the conflicting sense group; other senses of the entry still import', () => {
    const plan = planImport(
      [
        input(
          2,
          norm({ word: 'mix', exampleEn: '1', exampleVi: '1', ipaUS: '/a/' }),
        ),
        input(
          3,
          norm({ word: 'mix', exampleEn: '2', exampleVi: '2', ipaUS: '/b/' }),
        ),
        input(
          4,
          norm({
            word: 'mix',
            partOfSpeech: PartOfSpeech.VERB,
            meaningVi: 'trộn',
            exampleEn: '3',
            exampleVi: '3',
          }),
        ),
      ],
      new Map(),
    );
    expect(plan.rows.map((row) => row.status)).toEqual([
      ImportRowStatus.CONFLICT,
      ImportRowStatus.CONFLICT,
      ImportRowStatus.VALID,
    ]);
    expect(plan.entries[0]!.senses).toHaveLength(1);
    expect(plan.rows[2]!.action).toBe('NEW_ENTRY');
  });
});

describe('import planner: existing catalog (never overwrites)', () => {
  const existingSense = (
    over: Partial<{
      ipaUS: string;
      ipaUK: string | null;
      cefrLevel: CefrLevel | null;
      examples: Array<[string, string]>;
      categoryIds: string[];
    }> = {},
  ) => ({
    id: 'sense-1',
    senseKey: senseKey({
      partOfSpeech: PartOfSpeech.NOUN,
      meaningVi: 'Quyển sách',
    }),
    ipaUS: over.ipaUS ?? '/bʊk/',
    ipaUK: over.ipaUK ?? null,
    cefrLevel: over.cefrLevel ?? null,
    sortOrder: 0,
    maxExampleOrder: 1,
    exampleKeys: new Set(
      (over.examples ?? [['i read a book.', 'tôi đọc sách.']]).map(
        ([en, vi]) => `${en}${KEY_SEPARATOR}${vi}`,
      ),
    ),
    categoryIds: new Set(over.categoryIds ?? []),
  });
  const catalogWith = (
    status = RecordStatus.ACTIVE,
    sense = existingSense(),
  ): Catalog =>
    new Map([
      [
        'book',
        {
          id: 'entry-1',
          word: 'book',
          status,
          maxSenseOrder: 0,
          senses: new Map([[sense.senseKey, sense]]),
        },
      ],
    ]);

  it('reuses the existing entry, appends only new examples and skips exact duplicates', () => {
    const plan = planImport(
      [
        input(2, norm({ word: 'Book' })),
        input(
          3,
          norm({
            word: 'book',
            exampleEn: 'A new example.',
            exampleVi: 'Ví dụ mới.',
          }),
        ),
      ],
      catalogWith(),
    );
    expect(plan.rows.map((row) => row.status)).toEqual([
      ImportRowStatus.DUPLICATE,
      ImportRowStatus.VALID,
    ]);
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0]).toMatchObject({ existingEntryId: 'entry-1' });
    expect(plan.entries[0]!.senses[0]).toMatchObject({
      existingSenseId: 'sense-1',
      existingMaxExampleOrder: 1,
    });
    expect(plan.counts).toMatchObject({
      newEntries: 0,
      newSenses: 0,
      newExamples: 1,
      duplicateRows: 1,
    });
  });

  it('adds a new sense under an existing entry', () => {
    const plan = planImport(
      [
        input(
          2,
          norm({
            word: 'book',
            partOfSpeech: PartOfSpeech.VERB,
            meaningVi: 'đặt chỗ',
          }),
        ),
      ],
      catalogWith(),
    );
    expect(plan.counts).toMatchObject({
      newEntries: 0,
      newSenses: 1,
      newExamples: 1,
    });
    expect(plan.rows[0]!.action).toBe('NEW_SENSE');
    expect(plan.entries[0]!.existingMaxSenseOrder).toBe(0);
  });

  it('flags IPA and CEFR conflicts with the existing sense instead of overwriting', () => {
    const ipa = planImport(
      [
        input(
          2,
          norm({
            word: 'book',
            ipaUS: '/different/',
            exampleEn: 'x',
            exampleVi: 'x',
          }),
        ),
      ],
      catalogWith(),
    );
    expect(ipa.rows[0]).toMatchObject({ status: ImportRowStatus.CONFLICT });
    expect(ipa.rows[0]!.findings[0]!.message).toBe(
      'Dữ liệu nhập không khớp với nghĩa từ vựng đã tồn tại. Vui lòng kiểm tra phiên âm hoặc trình độ CEFR. (phiên âm IPA (Mỹ): /bʊk/ ≠ /different/)',
    );
    const cefr = planImport(
      [
        input(
          2,
          norm({
            word: 'book',
            cefrLevel: CefrLevel.C1,
            exampleEn: 'x',
            exampleVi: 'x',
          }),
        ),
      ],
      catalogWith(
        RecordStatus.ACTIVE,
        existingSense({ cefrLevel: CefrLevel.A1 }),
      ),
    );
    expect(
      cefr.rows[0]!.findings.some(
        (finding) => finding.code === 'CEFR_CONFLICT',
      ),
    ).toBe(true);
    expect(cefr.entries).toEqual([]);
  });

  it('reports (does not apply) values for fields the existing sense lacks', () => {
    const plan = planImport(
      [
        input(
          2,
          norm({
            word: 'book',
            cefrLevel: CefrLevel.A2,
            ipaUK: '/bʊk/',
            categoryIds: ['new-cat'],
            exampleEn: 'x',
            exampleVi: 'x',
          }),
        ),
      ],
      catalogWith(),
    );
    expect(plan.rows[0]!.status).toBe(ImportRowStatus.WARNING);
    expect(
      plan.rows[0]!.findings.map((finding) => finding.code).sort(),
    ).toEqual(['CATEGORIES_IGNORED', 'CEFR_IGNORED', 'IPA_UK_IGNORED']);
    expect(plan.counts.validRows).toBe(1);
    expect(plan.counts.warningRows).toBe(1);
  });

  it('never merges into or recreates an ARCHIVED entry', () => {
    const plan = planImport(
      [
        input(2, norm({ word: 'book' })),
        input(3, norm({ word: 'book', exampleEn: 'b', exampleVi: 'b' })),
      ],
      catalogWith(RecordStatus.ARCHIVED),
    );
    expect(
      plan.rows.every(
        (row) =>
          row.status === ImportRowStatus.CONFLICT &&
          row.findings[0]!.code === 'ARCHIVED_ENTRY',
      ),
    ).toBe(true);
    expect(plan.entries).toEqual([]);
    expect(plan.rows[0]!.findings[0]!.message).toContain('khôi phục');
  });
});

describe('import planner: editable size limits', () => {
  it('stops adding examples to a sense at the PUT limit (50) and flags the overflow', () => {
    const rows = Array.from({ length: 55 }, (_, index) =>
      input(
        index + 2,
        norm({
          word: 'run',
          exampleEn: `Example ${index}.`,
          exampleVi: `Ví dụ ${index}.`,
        }),
      ),
    );
    const plan = planImport(rows, new Map());
    expect(plan.counts.newExamples).toBe(50);
    expect(
      plan.rows.filter((row) => row.status === ImportRowStatus.CONFLICT),
    ).toHaveLength(5);
    expect(plan.rows.at(-1)!.findings[0]!.code).toBe('LIMIT_EXCEEDED');
  });

  it('stops adding senses to an entry at the limit (30)', () => {
    const rows = Array.from({ length: 33 }, (_, index) =>
      input(
        index + 2,
        norm({
          word: 'many',
          meaningVi: `nghĩa ${index}`,
          exampleEn: 'x',
          exampleVi: 'x',
        }),
      ),
    );
    const plan = planImport(rows, new Map());
    expect(plan.counts.newSenses).toBe(30);
    expect(plan.counts.conflictRows).toBe(3);
  });
});

describe('row validation', () => {
  const lookup = new CategoryLookup([
    {
      id: 'food',
      name: 'Food & Drink',
      slug: 'food-drink',
      status: RecordStatus.ACTIVE,
    },
    {
      id: 'daily',
      name: 'Daily Life',
      slug: 'daily-life',
      status: RecordStatus.ACTIVE,
    },
    {
      id: 'old',
      name: 'Legacy Topic',
      slug: 'legacy',
      status: RecordStatus.ARCHIVED,
    },
  ]);
  const mapping = Object.fromEntries(
    [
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
    ].map((key) => [key, key]),
  );
  const good = {
    word: 'Apple',
    ipa_us: '/ˈæp.əl/',
    part_of_speech: 'Noun',
    meaning_vi: 'Quả  táo',
    cefr_level: 'a1',
    categories: 'Food & Drink | daily life |  | Food & Drink',
    example_en: 'I eat an apple.',
    example_vi: 'Tôi ăn táo.',
    status: '',
  } as Record<string, string>;
  const run = (over: Record<string, string> = {}) =>
    validateRow(7, { ...good, ...over }, mapping, lookup);

  it('normalizes a valid row (case, whitespace, categories, CEFR)', () => {
    const { row, findings } = run();
    expect(findings).toEqual([]);
    expect(row).toMatchObject({
      word: 'Apple',
      entryKey: 'apple',
      partOfSpeech: PartOfSpeech.NOUN,
      meaningVi: 'Quả táo',
      cefrLevel: CefrLevel.A1,
      categoryIds: ['food', 'daily'],
      status: null,
      ipaUK: null,
    });
  });

  it.each([
    ['word', { word: '' }, 'REQUIRED_FIELD'],
    ['ipa_us', { ipa_us: '  ' }, 'REQUIRED_FIELD'],
    ['meaning_vi', { meaning_vi: '' }, 'REQUIRED_FIELD'],
    ['example_en', { example_en: '' }, 'REQUIRED_FIELD'],
    ['example_vi', { example_vi: '' }, 'REQUIRED_FIELD'],
    ['part_of_speech', { part_of_speech: '' }, 'REQUIRED_FIELD'],
    ['word', { word: 'x'.repeat(256) }, 'VALUE_TOO_LONG'],
    ['word', { word: 'bad\u0007word' }, 'INVALID_CHARACTERS'],
  ])('reports %s: %j → %s', (field, override, code) => {
    const { row, findings } = run(override);
    expect(row).toBeNull();
    expect(findings).toContainEqual(
      expect.objectContaining({ rowNumber: 7, field, code }),
    );
  });

  it('suggests a correction for a mistyped part of speech', () => {
    const { findings } = run({ part_of_speech: 'nounn' });
    expect(findings).toEqual([
      {
        rowNumber: 7,
        field: 'part_of_speech',
        code: 'INVALID_PART_OF_SPEECH',
        message: "Loại từ 'nounn' không hợp lệ.",
        originalValue: 'nounn',
        suggestedValue: 'noun',
      },
    ]);
    expect(
      run({ part_of_speech: 'gibberishword' }).findings[0]!.suggestedValue,
    ).toBeNull();
  });

  it('accepts canonical part-of-speech values in any casing, including auxiliary verb', () => {
    expect(parsePartOfSpeech('AUXILIARY_VERB')).toBe(
      PartOfSpeech.AUXILIARY_VERB,
    );
    expect(parsePartOfSpeech('auxiliary verb')).toBe(
      PartOfSpeech.AUXILIARY_VERB,
    );
    expect(parsePartOfSpeech('Adjective')).toBe(PartOfSpeech.ADJECTIVE);
    expect(parsePartOfSpeech('n')).toBeNull();
    expect(parsePartOfSpeech('adj')).toBeNull();
  });

  it.each(['B3', 'A5', 'Advanced', 'beginner'])(
    'rejects unsupported CEFR %s with Vietnamese message',
    (value) => {
      const { findings } = run({ cefr_level: value });
      expect(findings[0]).toMatchObject({
        code: 'INVALID_CEFR_LEVEL',
        message:
          'Trình độ CEFR không hợp lệ. Vui lòng chọn một giá trị được hỗ trợ.',
      });
    },
  );

  it('treats a blank CEFR as Unassigned and accepts Pre-A1 spellings', () => {
    expect(parseCefr('')).toBeNull();
    expect(parseCefr('pre-a1')).toBe(CefrLevel.PRE_A1);
    expect(parseCefr('PRE A1')).toBe(CefrLevel.PRE_A1);
    expect(parseCefr('C2')).toBe(CefrLevel.C2);
    expect(parseCefr('C3')).toBeUndefined();
  });

  it('rejects unknown, archived and inactive categories; never creates them', () => {
    const unknown = run({
      categories: 'Food & Drink | Business English 999',
    }).findings;
    expect(unknown).toEqual([
      expect.objectContaining({
        code: 'UNKNOWN_CATEGORY',
        message: "Chủ đề 'Business English 999' chưa tồn tại trong hệ thống.",
      }),
    ]);
    expect(run({ categories: 'Legacy Topic' }).findings[0]!.code).toBe(
      'CATEGORY_INACTIVE',
    );
    expect(run({ categories: 'food-drink' }).row!.categoryIds).toEqual([
      'food',
    ]);
  });

  it('validates status (blank → null, ACTIVE/INACTIVE only)', () => {
    expect(run({ status: 'inactive' }).row!.status).toBe(RecordStatus.INACTIVE);
    expect(run({ status: 'ARCHIVED' }).findings[0]!.code).toBe(
      'INVALID_STATUS',
    );
    expect(run({ status: 'Actve' }).findings[0]!.suggestedValue).toBe('ACTIVE');
  });

  it('works with a mapping that renames columns and leaves optional ones unmapped', () => {
    const custom = {
      word: 'Headword',
      ipa_us: 'IPA',
      part_of_speech: 'POS',
      meaning_vi: 'Nghĩa',
      example_en: 'EN',
      example_vi: 'VI',
    };
    const result = validateRow(
      2,
      {
        Headword: 'tea',
        IPA: '/tiː/',
        POS: 'noun',
        Nghĩa: 'trà',
        EN: 'Tea.',
        VI: 'Trà.',
      },
      custom,
      lookup,
    );
    expect(result.findings).toEqual([]);
    expect(result.row).toMatchObject({
      word: 'tea',
      cefrLevel: null,
      categoryIds: [],
      usageNote: null,
      status: null,
    });
  });

  it('suggests values with a bounded edit distance', () => {
    expect(suggestValue('verb', ['noun', 'verb'])).toBe('verb');
    expect(suggestValue('vrb', ['noun', 'verb'])).toBe('verb');
    expect(suggestValue('zzzzzz', ['noun', 'verb'])).toBeNull();
  });
});

describe('column mapping suggestion', () => {
  it('auto-maps the template headers exactly', () => {
    const headers = [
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
    ];
    expect(suggestMapping(headers)).toEqual(
      Object.fromEntries(headers.map((header) => [header, header])),
    );
  });

  it('maps equivalent headers from external files and leaves the rest null', () => {
    const mapping = suggestMapping([
      'Headword',
      'IPA (US)',
      'POS',
      'Vietnamese Meaning',
      'Example',
      'Translation',
      'Unrelated',
    ]);
    expect(mapping).toMatchObject({
      word: 'Headword',
      ipa_us: 'IPA (US)',
      part_of_speech: 'POS',
      meaning_vi: 'Vietnamese Meaning',
      example_en: 'Example',
      example_vi: 'Translation',
      ipa_uk: null,
      categories: null,
    });
  });

  it('never maps one source header to two targets', () => {
    const mapping = suggestMapping(['ipa', 'word']);
    expect(
      Object.values(mapping).filter((value) => value === 'ipa'),
    ).toHaveLength(1);
  });
});

describe('import batch status machine (spec §22.4)', () => {
  it('allows the happy path UPLOADED → MAPPED → VALIDATED → IMPORTING → COMPLETED', () => {
    expect(nextStatus(ImportBatchStatus.UPLOADED, 'MAP')).toBe(
      ImportBatchStatus.MAPPED,
    );
    expect(nextStatus(ImportBatchStatus.MAPPED, 'VALIDATE')).toBe(
      ImportBatchStatus.VALIDATED,
    );
    expect(nextStatus(ImportBatchStatus.VALIDATED, 'START_IMPORT')).toBe(
      ImportBatchStatus.IMPORTING,
    );
    expect(nextStatus(ImportBatchStatus.IMPORTING, 'COMPLETE')).toBe(
      ImportBatchStatus.COMPLETED,
    );
    expect(nextStatus(ImportBatchStatus.IMPORTING, 'COMPLETE_PARTIAL')).toBe(
      ImportBatchStatus.PARTIALLY_COMPLETED,
    );
    expect(nextStatus(ImportBatchStatus.IMPORTING, 'FAIL')).toBe(
      ImportBatchStatus.FAILED,
    );
  });

  it('allows re-mapping and re-validation before the import starts', () => {
    expect(nextStatus(ImportBatchStatus.VALIDATED, 'MAP')).toBe(
      ImportBatchStatus.MAPPED,
    );
    expect(nextStatus(ImportBatchStatus.VALIDATED, 'VALIDATE')).toBe(
      ImportBatchStatus.VALIDATED,
    );
  });

  it.each([
    [ImportBatchStatus.UPLOADED, 'VALIDATE'],
    [ImportBatchStatus.UPLOADED, 'START_IMPORT'],
    [ImportBatchStatus.MAPPED, 'START_IMPORT'],
    [ImportBatchStatus.IMPORTING, 'MAP'],
    [ImportBatchStatus.IMPORTING, 'START_IMPORT'],
    [ImportBatchStatus.COMPLETED, 'MAP'],
    [ImportBatchStatus.COMPLETED, 'START_IMPORT'],
    [ImportBatchStatus.FAILED, 'START_IMPORT'],
    [ImportBatchStatus.EXPIRED, 'MAP'],
    [ImportBatchStatus.EXPIRED, 'VALIDATE'],
    [ImportBatchStatus.COMPLETED, 'EXPIRE'],
    [ImportBatchStatus.IMPORTING, 'EXPIRE'],
  ] as const)('rejects %s + %s', (from, event) => {
    expect(nextStatus(from, event)).toBeNull();
  });

  it('identifies terminal statuses and hints the next operation', () => {
    for (const status of [
      ImportBatchStatus.COMPLETED,
      ImportBatchStatus.PARTIALLY_COMPLETED,
      ImportBatchStatus.FAILED,
      ImportBatchStatus.EXPIRED,
    ])
      expect(isTerminal(status)).toBe(true);
    expect(isTerminal(ImportBatchStatus.VALIDATED)).toBe(false);
    expect(nextAllowedOperation(ImportBatchStatus.UPLOADED)).toBe('MAPPING');
    expect(nextAllowedOperation(ImportBatchStatus.MAPPED)).toBe('VALIDATE');
    expect(nextAllowedOperation(ImportBatchStatus.VALIDATED)).toBe('CONFIRM');
    expect(nextAllowedOperation(ImportBatchStatus.COMPLETED)).toBeNull();
  });
});
