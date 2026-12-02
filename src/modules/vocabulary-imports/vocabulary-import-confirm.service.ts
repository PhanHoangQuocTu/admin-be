import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { AppException } from '../../common/http/app-exception.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import {
  normalizeExampleEn,
  normalizeExampleVi,
  normalizeMeaning,
  normalizeWord,
} from '../../common/text/normalize.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import {
  ImportBatchStatus,
  ImportRowResult,
  ImportRowStatus,
  RecordStatus,
} from '../../database/entities/enums.js';
import {
  VocabularyImportBatch,
  VocabularyImportRow,
} from '../../database/entities/vocabulary-import.entities.js';
import {
  VocabularyCategory,
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { chunks, loadCatalog } from './import-catalog.js';
import {
  planImport,
  type PlanInput,
  type PlannedEntry,
} from './import-planner.js';
import type { NormalizedRow } from './import-row-validator.js';
import { nextStatus } from './import-status.js';
import {
  VocabularyImportsService,
  type ImportResultSummary,
} from './vocabulary-imports.service.js';

interface RowOutcome {
  status: ImportRowResult;
  message: string;
  entryId: string | null;
  senseId: string | null;
  exampleId: string | null;
}

interface Claim {
  replay: ImportResultSummary | null;
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === '23505';

const stripAction = (
  row: NormalizedRow & { action?: string },
): NormalizedRow => {
  const { action: _action, ...rest } = row;
  return rest;
};

/**
 * Import confirmation (spec §26).
 *  Phase 1 (own short transaction): lock the batch row, enforce preconditions, move
 *    VALIDATED → IMPORTING and commit. A concurrent/duplicate confirm either replays the
 *    stored result (already finished) or is refused while the import is in flight.
 *  Phase 2 (one transaction, batch row locked): re-plan against the CURRENT catalog (a
 *    preview is never trusted), write new entries/senses/examples, store per-row results and
 *    the final status atomically. Concurrent creation of the same word is absorbed by a
 *    SAVEPOINT fallback that skips only the affected entry.
 *  A fatal error rolls phase 2 back entirely and is recorded as FAILED in a separate transaction.
 */
@Injectable()
export class VocabularyImportConfirmService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly imports: VocabularyImportsService,
    private readonly audit: AuditService,
    private readonly config: RuntimeConfig,
    private readonly logger: AppLogger,
  ) {}

  async confirm(
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<ImportResultSummary> {
    const claim = await this.imports.runLocked<Claim>(
      actor,
      id,
      async (manager, batch) => {
        if (
          batch.status === ImportBatchStatus.COMPLETED ||
          batch.status === ImportBatchStatus.PARTIALLY_COMPLETED
        )
          return { replay: batch.result as unknown as ImportResultSummary };
        if (batch.status === ImportBatchStatus.IMPORTING)
          throw new AppException('IMPORT_BATCH_ALREADY_CONFIRMED', {
            message: 'Lô nhập dữ liệu đang được xử lý. Vui lòng chờ kết quả.',
          });
        if (batch.status === ImportBatchStatus.FAILED)
          throw new AppException('IMPORT_BATCH_ALREADY_CONFIRMED', {
            message: 'Lô nhập dữ liệu đã thất bại. Vui lòng tải tệp lên lại.',
          });
        const next = nextStatus(batch.status, 'START_IMPORT');
        if (!next || !batch.validationSummary)
          throw new AppException('IMPORT_NOT_VALIDATED');
        if (
          Number(
            (batch.validationSummary as { validRows?: number }).validRows ?? 0,
          ) === 0
        )
          throw new AppException('IMPORT_INVALID_ROW', {
            message:
              'Không có dòng hợp lệ để nhập. Vui lòng kiểm tra báo cáo lỗi.',
          });
        await manager.update(
          VocabularyImportBatch,
          { id },
          {
            status: next,
            confirmedAt: new Date(),
            startedAt: new Date(),
          },
        );
        await this.audit.record(
          {
            actorId: actor.id,
            action: AuditAction.IMPORT_CONFIRMED,
            targetType: 'VOCABULARY_IMPORT_BATCH',
            targetId: id,
            meta,
            metadata: { fileName: batch.fileName, totalRows: batch.totalRows },
          },
          manager,
        );
        return { replay: null };
      },
    );
    if (claim.replay) return claim.replay;

    try {
      return await this.dataSource.transaction((manager) =>
        this.write(manager, actor, id, meta),
      );
    } catch (error) {
      this.logger.error({
        event: 'import_confirmation_failed',
        requestId: meta.requestId,
        batchId: id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      await this.markFailed(actor, id, meta);
      throw new AppException('IMPORT_CONFIRMATION_FAILED');
    }
  }

  private async markFailed(
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const batch = await manager
          .getRepository(VocabularyImportBatch)
          .findOneByOrFail({ id });
        const summary: ImportResultSummary = {
          batchId: id,
          fileName: batch.fileName,
          status: ImportBatchStatus.FAILED,
          totalRows: batch.totalRows,
          importedRows: 0,
          failedRows: batch.totalRows,
          skippedRows: 0,
          createdEntries: 0,
          createdSenses: 0,
          createdExamples: 0,
          startedAt: batch.startedAt?.toISOString() ?? null,
          completedAt: new Date().toISOString(),
          failureSummary:
            'Lỗi hệ thống khi ghi dữ liệu. Không có dữ liệu nào được thay đổi.',
        };
        await manager.update(
          VocabularyImportBatch,
          { id },
          {
            status: ImportBatchStatus.FAILED,
            completedAt: new Date(),
            result: summary,
          },
        );
        await this.audit.record(
          {
            actorId: actor.id,
            action: AuditAction.IMPORT_FAILED,
            targetType: 'VOCABULARY_IMPORT_BATCH',
            targetId: id,
            meta,
            metadata: { fileName: batch.fileName },
          },
          manager,
        );
      });
    } catch {
      // The original failure is already logged; a bookkeeping failure must not mask it.
    }
  }

  private async write(
    manager: EntityManager,
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<ImportResultSummary> {
    const batch = await manager
      .getRepository(VocabularyImportBatch)
      .createQueryBuilder('batch')
      .setLock('pessimistic_write')
      .where('batch.id = :id', { id })
      .getOneOrFail();
    const staged = await manager.getRepository(VocabularyImportRow).find({
      where: { batchId: id },
      order: { rowNumber: 'ASC' },
      take: this.config.env.IMPORT_MAX_ROWS + 1,
    });
    // Categories can be archived/deactivated after validation: re-check them under FOR SHARE so
    // no NEW link is created to a non-active category (spec §18.5, §26.4).
    const stagedCategoryIds = [
      ...new Set(
        staged.flatMap(
          (row) =>
            (row.normalized as unknown as NormalizedRow | null)?.categoryIds ??
            [],
        ),
      ),
    ];
    const activeCategories = new Set(
      stagedCategoryIds.length === 0
        ? []
        : (
            await manager.getRepository(VocabularyCategory).find({
              where: { id: In(stagedCategoryIds), status: RecordStatus.ACTIVE },
              lock: { mode: 'pessimistic_read' },
            })
          ).map((category) => category.id),
    );
    const inputs: PlanInput[] = staged.map((row) => {
      const normalized = row.normalized
        ? stripAction(
            row.normalized as unknown as NormalizedRow & { action?: string },
          )
        : null;
      if (normalized?.categoryIds.some((id) => !activeCategories.has(id)))
        return {
          rowNumber: row.rowNumber,
          row: null,
          findings: [
            {
              rowNumber: row.rowNumber,
              field: 'categories',
              code: 'CATEGORY_INACTIVE',
              message:
                'Chủ đề đã bị vô hiệu hóa hoặc lưu trữ sau khi kiểm tra nên không thể gán mới.',
              originalValue: null,
              suggestedValue: null,
            },
          ],
        };
      return {
        rowNumber: row.rowNumber,
        row: normalized,
        // Field-level errors only exist for rows that never normalized.
        findings: row.normalized ? [] : row.findings,
      };
    });
    const catalog = await loadCatalog(
      manager,
      inputs.flatMap((input) => (input.row ? [input.row.entryKey] : [])),
      true,
    );
    const plan = planImport(inputs, catalog);

    const outcomes = new Map<number, RowOutcome>();
    const skippedEntries = new Set<string>();
    const created = { entries: 0, senses: 0, examples: 0 };
    const touched = new Set<string>();

    const newEntries = plan.entries.filter((entry) => !entry.existingEntryId);
    const appended = plan.entries.filter((entry) => entry.existingEntryId);

    const writeEntries = (target: EntityManager, entries: PlannedEntry[]) =>
      this.insertEntries(target, entries, actor.id, outcomes, created);
    try {
      // Fast path: one savepoint for every new entry (bulk inserts).
      await manager.transaction((savepoint) =>
        writeEntries(savepoint, newEntries),
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Another writer created one of the words after planning. The failed savepoint wrote
      // nothing (counters/outcomes are only updated after its inserts), so redo entry by
      // entry and skip only the colliding one.
      for (const entry of newEntries)
        try {
          await manager.transaction((savepoint) =>
            writeEntries(savepoint, [entry]),
          );
        } catch (inner) {
          if (!isUniqueViolation(inner)) throw inner;
          skippedEntries.add(entry.entryKey);
          for (const sense of entry.senses)
            for (const example of sense.examples)
              outcomes.set(example.rowNumber, {
                status: ImportRowResult.SKIPPED,
                message: `Từ '${entry.word}' vừa được tạo bởi một thao tác khác. Vui lòng xem lại và nhập lại nếu cần.`,
                entryId: null,
                senseId: null,
                exampleId: null,
              });
        }
    }
    await this.appendToExisting(
      manager,
      appended,
      actor.id,
      outcomes,
      created,
      touched,
    );

    if (touched.size > 0)
      await manager.query(
        `UPDATE vocabulary_entries
            SET version = version + 1, updated_by = $1, updated_at = now()
          WHERE id = ANY($2::uuid[])`,
        [actor.id, [...touched]],
      );

    // Per-row results: everything that did not write is an intentional SKIP with its reason.
    const results = plan.rows.map((planned) => {
      const written = outcomes.get(planned.rowNumber);
      const outcome: RowOutcome = written ?? {
        status: ImportRowResult.SKIPPED,
        message:
          planned.findings[0]?.message ??
          (planned.status === ImportRowStatus.INVALID
            ? 'Dòng không hợp lệ nên đã bị bỏ qua.'
            : 'Dòng không tạo dữ liệu mới nên đã bị bỏ qua.'),
        entryId: null,
        senseId: null,
        exampleId: null,
      };
      return {
        planned,
        outcome,
        id: staged.find((row) => row.rowNumber === planned.rowNumber)!.id,
      };
    });
    for (const part of chunks(results, 250))
      await manager.query(
        `UPDATE vocabulary_import_rows r
            SET status = v.status, findings = v.findings, result_status = v.result_status,
                result_message = v.result_message, result_entry_id = v.entry_id,
                result_sense_id = v.sense_id, result_example_id = v.example_id
           FROM jsonb_to_recordset($1::jsonb) AS v(id uuid, status text, findings jsonb, result_status text, result_message text, entry_id uuid, sense_id uuid, example_id uuid)
          WHERE r.id = v.id AND r.batch_id = $2`,
        [
          JSON.stringify(
            part.map(({ planned, outcome, id: rowId }) => ({
              id: rowId,
              status: planned.status,
              findings: planned.findings,
              result_status: outcome.status,
              result_message: outcome.message,
              entry_id: outcome.entryId,
              sense_id: outcome.senseId,
              example_id: outcome.exampleId,
            })),
          ),
          id,
        ],
      );

    const importedRows = results.filter(
      (item) => item.outcome.status === ImportRowResult.IMPORTED,
    ).length;
    const skippedRows = results.length - importedRows;
    const finalStatus =
      importedRows === 0
        ? ImportBatchStatus.FAILED
        : skippedRows > 0
          ? ImportBatchStatus.PARTIALLY_COMPLETED
          : ImportBatchStatus.COMPLETED;
    const completedAt = new Date();
    const summary: ImportResultSummary = {
      batchId: id,
      fileName: batch.fileName,
      status: finalStatus,
      totalRows: batch.totalRows,
      importedRows,
      failedRows: 0,
      skippedRows,
      createdEntries: created.entries,
      createdSenses: created.senses,
      createdExamples: created.examples,
      startedAt: batch.startedAt?.toISOString() ?? null,
      completedAt: completedAt.toISOString(),
      ...(importedRows === 0
        ? {
            failureSummary:
              'Không có dòng nào được nhập: dữ liệu đã thay đổi hoặc xung đột kể từ lần xem trước.',
          }
        : {}),
    };
    await manager.update(
      VocabularyImportBatch,
      { id },
      {
        status: finalStatus,
        completedAt,
        result: summary,
      },
    );
    await this.audit.record(
      {
        actorId: actor.id,
        action:
          importedRows === 0
            ? AuditAction.IMPORT_FAILED
            : AuditAction.IMPORT_COMPLETED,
        targetType: 'VOCABULARY_IMPORT_BATCH',
        targetId: id,
        meta,
        metadata: {
          fileName: batch.fileName,
          importedRows,
          skippedRows,
          createdEntries: created.entries,
          createdSenses: created.senses,
          createdExamples: created.examples,
        },
      },
      manager,
    );
    return summary;
  }

  /** Bulk inserts (chunked) for brand-new entries and their senses/examples/links. */
  private async insertEntries(
    manager: EntityManager,
    entries: PlannedEntry[],
    actorId: string,
    outcomes: Map<number, RowOutcome>,
    created: { entries: number; senses: number; examples: number },
  ): Promise<void> {
    const entryRows: Array<Partial<VocabularyEntry>> = [];
    const senseRows: Array<Partial<VocabularySense>> = [];
    const exampleRows: Array<Partial<VocabularyExample>> = [];
    const linkRows: Array<Partial<VocabularySenseCategory>> = [];
    const local = new Map<number, RowOutcome>();
    for (const entry of entries) {
      const entryId = randomUUID();
      entryRows.push({
        id: entryId,
        word: entry.word,
        normalizedWord: normalizeWord(entry.word),
        status: entry.status,
        version: 1,
        createdBy: actorId,
        updatedBy: actorId,
        archivedAt: null,
        archivedBy: null,
      });
      entry.senses.forEach((sense, senseIndex) => {
        const senseId = randomUUID();
        senseRows.push(this.senseRow(senseId, entryId, sense, senseIndex));
        for (const categoryId of sense.categoryIds)
          linkRows.push({ senseId, categoryId });
        sense.examples.forEach((example, exampleIndex) => {
          const exampleId = randomUUID();
          exampleRows.push(
            this.exampleRow(exampleId, senseId, example, exampleIndex),
          );
          local.set(example.rowNumber, {
            status: ImportRowResult.IMPORTED,
            message: 'Đã nhập thành công.',
            entryId,
            senseId,
            exampleId,
          });
        });
      });
    }
    for (const part of chunks(entryRows))
      await manager.insert(VocabularyEntry, part as never);
    for (const part of chunks(senseRows))
      await manager.insert(VocabularySense, part as never);
    for (const part of chunks(exampleRows))
      await manager.insert(VocabularyExample, part as never);
    for (const part of chunks(linkRows))
      await manager.insert(VocabularySenseCategory, part as never);
    for (const [row, outcome] of local) outcomes.set(row, outcome);
    created.entries += entryRows.length;
    created.senses += senseRows.length;
    created.examples += exampleRows.length;
  }

  /** New senses/examples under entries that already exist (entry rows are locked). */
  private async appendToExisting(
    manager: EntityManager,
    entries: PlannedEntry[],
    _actorId: string,
    outcomes: Map<number, RowOutcome>,
    created: { entries: number; senses: number; examples: number },
    touched: Set<string>,
  ): Promise<void> {
    const senseRows: Array<Partial<VocabularySense>> = [];
    const exampleRows: Array<Partial<VocabularyExample>> = [];
    const linkRows: Array<Partial<VocabularySenseCategory>> = [];
    for (const entry of entries) {
      let nextSenseOrder = entry.existingMaxSenseOrder + 1;
      touched.add(entry.existingEntryId!);
      for (const sense of entry.senses) {
        let senseId = sense.existingSenseId;
        let exampleOrder = sense.existingMaxExampleOrder + 1;
        if (!senseId) {
          senseId = randomUUID();
          senseRows.push(
            this.senseRow(
              senseId,
              entry.existingEntryId!,
              sense,
              nextSenseOrder,
            ),
          );
          nextSenseOrder += 1;
          for (const categoryId of sense.categoryIds)
            linkRows.push({ senseId, categoryId });
          exampleOrder = 0;
        }
        for (const example of sense.examples) {
          const exampleId = randomUUID();
          exampleRows.push(
            this.exampleRow(exampleId, senseId, example, exampleOrder),
          );
          exampleOrder += 1;
          outcomes.set(example.rowNumber, {
            status: ImportRowResult.IMPORTED,
            message: 'Đã nhập thành công.',
            entryId: entry.existingEntryId,
            senseId,
            exampleId,
          });
        }
      }
    }
    for (const part of chunks(senseRows))
      await manager.insert(VocabularySense, part as never);
    for (const part of chunks(exampleRows))
      await manager.insert(VocabularyExample, part as never);
    for (const part of chunks(linkRows))
      await manager.insert(VocabularySenseCategory, part as never);
    created.senses += senseRows.length;
    created.examples += exampleRows.length;
  }

  private senseRow(
    id: string,
    entryId: string,
    sense: PlannedEntry['senses'][number],
    sortOrder: number,
  ): Partial<VocabularySense> {
    return {
      id,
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
    };
  }

  private exampleRow(
    id: string,
    senseId: string,
    example: { exampleEn: string; exampleVi: string },
    sortOrder: number,
  ): Partial<VocabularyExample> {
    return {
      id,
      senseId,
      exampleEn: example.exampleEn,
      exampleVi: example.exampleVi,
      normalizedExampleEn: normalizeExampleEn(example.exampleEn),
      normalizedExampleVi: normalizeExampleVi(example.exampleVi),
      sortOrder,
      archivedAt: null,
    };
  }
}
