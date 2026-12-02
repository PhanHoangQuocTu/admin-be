import {
  CefrLevel,
  ImportRowStatus,
  RecordStatus,
  type PartOfSpeech,
} from '../../database/entities/enums.js';
import type { ImportFinding } from '../../database/entities/vocabulary-import.entities.js';
import { ERROR_CATALOG } from '../../common/http/error-codes.js';
import { MAX_EXAMPLES, MAX_SENSES } from '../vocabulary/dto/vocabulary.dto.js';
import type { NormalizedRow } from './import-row-validator.js';

/** Existing catalog state relevant to the batch (active senses/examples only). */
export interface ExistingSense {
  id: string;
  senseKey: string;
  ipaUS: string;
  ipaUK: string | null;
  cefrLevel: CefrLevel | null;
  sortOrder: number;
  maxExampleOrder: number;
  exampleKeys: Set<string>;
  categoryIds: Set<string>;
}

export interface ExistingEntry {
  id: string;
  word: string;
  status: RecordStatus;
  maxSenseOrder: number;
  senses: Map<string, ExistingSense>;
}

export type Catalog = Map<string, ExistingEntry>;

export type RowAction = 'NEW_ENTRY' | 'NEW_SENSE' | 'NEW_EXAMPLE' | 'NONE';

export interface PlannedRow {
  rowNumber: number;
  status: ImportRowStatus;
  findings: ImportFinding[];
  action: RowAction;
}

export interface PlannedExample {
  rowNumber: number;
  exampleEn: string;
  exampleVi: string;
}

export interface PlannedSense {
  senseKey: string;
  partOfSpeech: PartOfSpeech;
  meaningVi: string;
  ipaUS: string;
  ipaUK: string | null;
  cefrLevel: CefrLevel | null;
  usageNote: string | null;
  categoryIds: string[];
  examples: PlannedExample[];
  /** Set when the sense already exists and only examples are appended. */
  existingSenseId: string | null;
  existingMaxExampleOrder: number;
}

export interface PlannedEntry {
  entryKey: string;
  word: string;
  status: RecordStatus;
  existingEntryId: string | null;
  existingMaxSenseOrder: number;
  senses: PlannedSense[];
}

export interface PlanCounts {
  totalRows: number;
  validRows: number;
  warningRows: number;
  invalidRows: number;
  duplicateRows: number;
  conflictRows: number;
  newEntries: number;
  newSenses: number;
  newExamples: number;
}

export interface ImportPlan {
  rows: PlannedRow[];
  entries: PlannedEntry[];
  counts: PlanCounts;
}

export interface PlanInput {
  rowNumber: number;
  row: NormalizedRow | null;
  /** Findings produced by field validation (errors for invalid rows). */
  findings: ImportFinding[];
}

const IMPORT_CONFLICT_MESSAGE = ERROR_CATALOG.IMPORT_CONFLICT.message;

/** First non-empty value among rows; undefined when none provided. */
const distinct = <T>(values: T[]): T[] => [
  ...new Set(values.filter((value) => value !== null && value !== undefined)),
];

function conflictFinding(
  rowNumber: number,
  field: string,
  code: string,
  message: string,
  originalValue?: string | null,
): ImportFinding {
  return {
    rowNumber,
    field,
    code,
    message,
    originalValue: originalValue ?? null,
    suggestedValue: null,
  };
}

/**
 * Pure planning step shared by validation/preview and confirmation (spec §25, §26).
 * Documented deterministic rules:
 *  - rows with the same entry + sense identity form one Sense group; each row is one Example;
 *  - blank optional cells never conflict and never clear data; the first non-blank value wins
 *    only when all non-blank values agree, otherwise the whole Sense group is a CONFLICT;
 *  - categories of the rows of one Sense group are merged (union);
 *  - an existing Sense keeps its IPA/CEFR/categories (differences are CONFLICT or ignored
 *    WARNING, never overwritten); only new Examples are appended;
 *  - archived Entries and conflicting groups are skipped, never recreated or merged.
 */
export function planImport(inputs: PlanInput[], catalog: Catalog): ImportPlan {
  const rows: PlannedRow[] = inputs.map((input) => ({
    rowNumber: input.rowNumber,
    status: input.row ? ImportRowStatus.VALID : ImportRowStatus.INVALID,
    findings: [...input.findings],
    action: 'NONE',
  }));
  const byRowNumber = new Map(
    rows.map((row, index) => [row.rowNumber, { row, index }]),
  );

  // 1. group valid rows: entry → sense → rows (file order preserved)
  const entryGroups = new Map<string, Map<string, NormalizedRowWithNumber[]>>();
  for (const input of inputs) {
    if (!input.row) continue;
    const senses = entryGroups.get(input.row.entryKey) ?? new Map();
    const list = senses.get(input.row.senseKey) ?? [];
    list.push({ ...input.row, rowNumber: input.rowNumber });
    senses.set(input.row.senseKey, list);
    entryGroups.set(input.row.entryKey, senses);
  }

  const flag = (
    rowNumber: number,
    status: ImportRowStatus,
    finding?: ImportFinding,
  ) => {
    const planned = byRowNumber.get(rowNumber)!.row;
    planned.status = status;
    if (finding) planned.findings.push(finding);
  };
  const warn = (rowNumber: number, finding: ImportFinding) => {
    const planned = byRowNumber.get(rowNumber)!.row;
    planned.findings.push(finding);
    if (planned.status === ImportRowStatus.VALID)
      planned.status = ImportRowStatus.WARNING;
  };

  const plannedEntries: PlannedEntry[] = [];

  for (const [entryKey, senseGroups] of entryGroups) {
    const allRows = [...senseGroups.values()].flat();
    const existing = catalog.get(entryKey);

    if (existing?.status === RecordStatus.ARCHIVED) {
      for (const row of allRows)
        flag(
          row.rowNumber,
          ImportRowStatus.CONFLICT,
          conflictFinding(
            row.rowNumber,
            'word',
            'ARCHIVED_ENTRY',
            `Từ '${row.word}' đã tồn tại ở trạng thái lưu trữ. Vui lòng khôi phục từ hiện có trước khi nhập.`,
            row.word,
          ),
        );
      continue;
    }

    const requested = distinct(allRows.map((row) => row.status));
    if (requested.length > 1) {
      for (const row of allRows)
        flag(
          row.rowNumber,
          ImportRowStatus.CONFLICT,
          conflictFinding(
            row.rowNumber,
            'status',
            'STATUS_CONFLICT',
            `Các dòng của từ '${row.word}' yêu cầu trạng thái khác nhau (${requested.join(', ')}). Vui lòng thống nhất trạng thái.`,
            row.status,
          ),
        );
      continue;
    }

    const entry: PlannedEntry = {
      entryKey,
      word: allRows[0]!.word,
      status: requested[0] ?? RecordStatus.ACTIVE,
      existingEntryId: existing?.id ?? null,
      existingMaxSenseOrder: existing?.maxSenseOrder ?? -1,
      senses: [],
    };

    let entryStarted = false;
    for (const [senseKey, group] of senseGroups) {
      const first = group[0]!;
      const existingSense = existing?.senses.get(senseKey);

      // PUT caps senses per entry; imports must not push an entry beyond what can be edited.
      const sensesAfter =
        (existing?.senses.size ?? 0) +
        entry.senses.filter((planned) => !planned.existingSenseId).length;
      if (!existingSense && sensesAfter >= MAX_SENSES) {
        for (const row of group)
          flag(
            row.rowNumber,
            ImportRowStatus.CONFLICT,
            conflictFinding(
              row.rowNumber,
              'meaning_vi',
              'LIMIT_EXCEEDED',
              `Từ '${row.word}' đã đạt tối đa ${MAX_SENSES} nghĩa.`,
              row.meaningVi,
            ),
          );
        continue;
      }

      // 2. reconcile values among the rows of this group
      const conflicts: Array<{
        field: string;
        code: string;
        label: string;
        values: string[];
      }> = [];
      const ipaUS = distinct(group.map((row) => row.ipaUS));
      const ipaUK = distinct(group.map((row) => row.ipaUK));
      const cefr = distinct(group.map((row) => row.cefrLevel));
      const notes = distinct(group.map((row) => row.usageNote));
      if (ipaUS.length > 1)
        conflicts.push({
          field: 'ipa_us',
          code: 'IPA_CONFLICT',
          label: 'phiên âm IPA (Mỹ)',
          values: ipaUS,
        });
      if (ipaUK.length > 1)
        conflicts.push({
          field: 'ipa_uk',
          code: 'IPA_CONFLICT',
          label: 'phiên âm IPA (Anh)',
          values: ipaUK as string[],
        });
      if (cefr.length > 1)
        conflicts.push({
          field: 'cefr_level',
          code: 'CEFR_CONFLICT',
          label: 'trình độ CEFR',
          values: cefr as string[],
        });
      if (notes.length > 1)
        conflicts.push({
          field: 'usage_note',
          code: 'USAGE_NOTE_CONFLICT',
          label: 'ghi chú sử dụng',
          values: notes as string[],
        });

      const merged = {
        ipaUS: ipaUS[0]!,
        ipaUK: (ipaUK[0] as string | undefined) ?? null,
        cefrLevel: (cefr[0] as CefrLevel | undefined) ?? null,
        usageNote: (notes[0] as string | undefined) ?? null,
        categoryIds: [...new Set(group.flatMap((row) => row.categoryIds))],
      };

      // 3. compare with the existing Sense (never overwrite)
      if (existingSense) {
        if (existingSense.ipaUS !== merged.ipaUS)
          conflicts.push({
            field: 'ipa_us',
            code: 'IPA_CONFLICT',
            label: 'phiên âm IPA (Mỹ)',
            values: [existingSense.ipaUS, merged.ipaUS],
          });
        if (
          merged.ipaUK &&
          existingSense.ipaUK &&
          existingSense.ipaUK !== merged.ipaUK
        )
          conflicts.push({
            field: 'ipa_uk',
            code: 'IPA_CONFLICT',
            label: 'phiên âm IPA (Anh)',
            values: [existingSense.ipaUK, merged.ipaUK],
          });
        if (
          merged.cefrLevel &&
          existingSense.cefrLevel &&
          existingSense.cefrLevel !== merged.cefrLevel
        )
          conflicts.push({
            field: 'cefr_level',
            code: 'CEFR_CONFLICT',
            label: 'trình độ CEFR',
            values: [existingSense.cefrLevel, merged.cefrLevel],
          });
      }

      if (conflicts.length > 0) {
        for (const row of group)
          for (const conflict of conflicts)
            flag(
              row.rowNumber,
              ImportRowStatus.CONFLICT,
              conflictFinding(
                row.rowNumber,
                conflict.field,
                conflict.code,
                `${IMPORT_CONFLICT_MESSAGE} (${conflict.label}: ${conflict.values.join(' ≠ ')})`,
                null,
              ),
            );
        continue;
      }

      // 4. examples: duplicates against the database and inside the file
      const seenKeys = new Set(existingSense?.exampleKeys ?? []);
      const firstRowOf = new Map<string, number>();
      const examples: PlannedExample[] = [];
      for (const row of group) {
        if (seenKeys.has(row.exampleKey)) {
          const inFile = firstRowOf.get(row.exampleKey);
          flag(
            row.rowNumber,
            ImportRowStatus.DUPLICATE,
            conflictFinding(
              row.rowNumber,
              'example_en',
              'IMPORT_DUPLICATE_ROW',
              inFile
                ? `Dòng trùng với dòng ${inFile} trong cùng tệp.`
                : 'Câu ví dụ này đã tồn tại trong nghĩa hiện có nên sẽ được bỏ qua.',
              row.exampleEn,
            ),
          );
          continue;
        }
        if (
          (existingSense?.exampleKeys.size ?? 0) + examples.length >=
          MAX_EXAMPLES
        ) {
          flag(
            row.rowNumber,
            ImportRowStatus.CONFLICT,
            conflictFinding(
              row.rowNumber,
              'example_en',
              'LIMIT_EXCEEDED',
              `Một nghĩa chỉ được có tối đa ${MAX_EXAMPLES} ví dụ.`,
              row.exampleEn,
            ),
          );
          continue;
        }
        seenKeys.add(row.exampleKey);
        firstRowOf.set(row.exampleKey, row.rowNumber);
        examples.push({
          rowNumber: row.rowNumber,
          exampleEn: row.exampleEn,
          exampleVi: row.exampleVi,
        });
      }
      if (examples.length === 0) continue;

      // 5. values supplied for an existing Sense that cannot be applied are reported, not applied
      if (existingSense) {
        if (merged.cefrLevel && !existingSense.cefrLevel)
          warn(
            first.rowNumber,
            conflictFinding(
              first.rowNumber,
              'cefr_level',
              'CEFR_IGNORED',
              'Nghĩa đã tồn tại chưa có CEFR; giá trị trong tệp không được ghi đè.',
            ),
          );
        if (merged.ipaUK && !existingSense.ipaUK)
          warn(
            first.rowNumber,
            conflictFinding(
              first.rowNumber,
              'ipa_uk',
              'IPA_UK_IGNORED',
              'Nghĩa đã tồn tại chưa có phiên âm Anh; giá trị trong tệp không được ghi đè.',
            ),
          );
        if (merged.categoryIds.some((id) => !existingSense.categoryIds.has(id)))
          warn(
            first.rowNumber,
            conflictFinding(
              first.rowNumber,
              'categories',
              'CATEGORIES_IGNORED',
              'Chủ đề của nghĩa đã tồn tại không bị thay đổi bởi lần nhập này.',
            ),
          );
      }

      const newEntry = !existing && !entryStarted;
      examples.forEach((example, index) => {
        const planned = byRowNumber.get(example.rowNumber)!.row;
        planned.action =
          index === 0 && !existingSense
            ? newEntry
              ? 'NEW_ENTRY'
              : 'NEW_SENSE'
            : 'NEW_EXAMPLE';
      });
      entryStarted = true;
      entry.senses.push({
        senseKey,
        partOfSpeech: first.partOfSpeech,
        meaningVi: first.meaningVi,
        ...merged,
        examples,
        existingSenseId: existingSense?.id ?? null,
        existingMaxExampleOrder: existingSense?.maxExampleOrder ?? -1,
      });
    }
    if (entry.senses.length > 0) plannedEntries.push(entry);
  }

  const count = (status: ImportRowStatus) =>
    rows.filter((row) => row.status === status).length;
  const counts: PlanCounts = {
    totalRows: rows.length,
    validRows: count(ImportRowStatus.VALID) + count(ImportRowStatus.WARNING),
    warningRows: count(ImportRowStatus.WARNING),
    invalidRows: count(ImportRowStatus.INVALID),
    duplicateRows: count(ImportRowStatus.DUPLICATE),
    conflictRows: count(ImportRowStatus.CONFLICT),
    newEntries: plannedEntries.filter((entry) => !entry.existingEntryId).length,
    newSenses: plannedEntries.reduce(
      (total, entry) =>
        total + entry.senses.filter((sense) => !sense.existingSenseId).length,
      0,
    ),
    newExamples: plannedEntries.reduce(
      (total, entry) =>
        total +
        entry.senses.reduce((sum, sense) => sum + sense.examples.length, 0),
      0,
    ),
  };
  return { rows, entries: plannedEntries, counts };
}

type NormalizedRowWithNumber = NormalizedRow & { rowNumber: number };
