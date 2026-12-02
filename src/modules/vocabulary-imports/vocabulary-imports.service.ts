import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  AppException,
  type FieldError,
} from '../../common/http/app-exception.js';
import { Paged } from '../../common/http/api-contract.js';
import {
  likePattern,
  offsetOf,
  pageResult,
} from '../../common/pagination/pagination.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import {
  ImportBatchStatus,
  ImportRowStatus,
  Role,
} from '../../database/entities/enums.js';
import { User } from '../../database/entities/user.entity.js';
import {
  VocabularyImportBatch,
  VocabularyImportRow,
  type ImportFinding,
  type ImportMapping,
} from '../../database/entities/vocabulary-import.entities.js';
import type { Principal } from '../authorization/auth.decorators.js';
import type {
  ErrorReportQueryDto,
  ImportListQueryDto,
  ImportRowsQueryDto,
  SaveMappingDto,
} from './dto/import.dto.js';
import { chunks, loadCatalog, loadCategoryLookup } from './import-catalog.js';
import {
  IMPORT_COLUMNS,
  OPTIONAL_COLUMNS,
  REQUIRED_COLUMNS,
  isImportColumn,
  suggestMapping,
} from './import-columns.js';
import { planImport, type PlanInput } from './import-planner.js';
import {
  validateRow,
  type NormalizedRow,
  type ResolvedMapping,
} from './import-row-validator.js';
import {
  isTerminal,
  nextAllowedOperation,
  nextStatus,
} from './import-status.js';
import { parseUpload, safeFileName } from './file-parser.js';
import { toCsv } from './spreadsheet-safety.js';
import { buildTableWorkbook } from './workbook.js';

/** Minimal shape of the multer memory file used here. */
export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const EXPIRABLE: readonly ImportBatchStatus[] = [
  ImportBatchStatus.UPLOADED,
  ImportBatchStatus.MAPPED,
  ImportBatchStatus.VALIDATED,
];
const REPORT_HEADERS = [
  'row_number',
  'word',
  'field',
  'original_value',
  'error_code',
  'error_message',
  'suggested_correction',
] as const;

const SORT_COLUMNS = {
  createdAt: 'batch.createdAt',
  fileName: 'batch.fileName',
  status: 'batch.status',
  totalRows: 'batch.totalRows',
} as const;

export interface ImportResultSummary {
  batchId: string;
  fileName: string;
  status: ImportBatchStatus;
  totalRows: number;
  importedRows: number;
  failedRows: number;
  skippedRows: number;
  createdEntries: number;
  createdSenses: number;
  createdExamples: number;
  startedAt: string | null;
  completedAt: string | null;
  failureSummary?: string;
}

const batchNotFound = () => new AppException('IMPORT_BATCH_NOT_FOUND');

@Injectable()
export class VocabularyImportsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: RuntimeConfig,
    @InjectRepository(VocabularyImportBatch)
    private readonly batches: Repository<VocabularyImportBatch>,
    @InjectRepository(VocabularyImportRow)
    private readonly rowsRepository: Repository<VocabularyImportRow>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  // ---------------------------------------------------------------- helpers

  private async creators(
    ids: string[],
  ): Promise<Map<string, { id: string; fullName: string }>> {
    const map = new Map<string, { id: string; fullName: string }>();
    if (ids.length === 0) return map;
    const rows = await this.users.find({
      where: { id: In([...new Set(ids)]) },
      select: { id: true, fullName: true },
    });
    for (const row of rows)
      map.set(row.id, { id: row.id, fullName: row.fullName });
    return map;
  }

  private summarize(
    batch: VocabularyImportBatch,
    creator: { id: string; fullName: string } | undefined,
  ) {
    const result = (batch.result ?? {}) as Partial<ImportResultSummary>;
    return {
      id: batch.id,
      fileName: batch.fileName,
      fileType: batch.fileType,
      fileSize: batch.fileSize,
      status: batch.status,
      sheetName: batch.sheetName,
      creator: creator ?? { id: batch.createdBy, fullName: null },
      createdAt: batch.createdAt,
      expiresAt: batch.expiresAt,
      validatedAt: batch.validatedAt,
      confirmedAt: batch.confirmedAt,
      completedAt: batch.completedAt,
      totalRows: batch.totalRows,
      importedRows: result.importedRows ?? null,
      failedRows: result.failedRows ?? null,
      skippedRows: result.skippedRows ?? null,
    };
  }

  private async lockBatch(
    manager: EntityManager,
    id: string,
  ): Promise<VocabularyImportBatch> {
    const batch = await manager
      .getRepository(VocabularyImportBatch)
      .createQueryBuilder('batch')
      .setLock('pessimistic_write')
      .where('batch.id = :id', { id })
      .getOne();
    if (!batch) throw batchNotFound();
    return batch;
  }

  /** The creator and SUPER_ADMIN operate on a batch; other administrators may only read it. */
  private assertOwner(actor: Principal, batch: VocabularyImportBatch): void {
    if (batch.createdBy !== actor.id && actor.role !== Role.SUPER_ADMIN)
      throw new AppException('ACCESS_FORBIDDEN');
  }

  private conflictForStatus(status: ImportBatchStatus): AppException {
    if (status === ImportBatchStatus.EXPIRED)
      return new AppException('IMPORT_BATCH_EXPIRED');
    return new AppException('IMPORT_BATCH_ALREADY_CONFIRMED');
  }

  /**
   * Runs `handler` with the batch row locked. Expiry is enforced here, at request time:
   * an unconfirmed batch past `expiresAt` becomes EXPIRED (committed) and the request fails.
   */
  private async mutate<T>(
    actor: Principal,
    id: string,
    handler: (
      manager: EntityManager,
      batch: VocabularyImportBatch,
    ) => Promise<T>,
  ): Promise<T> {
    const outcome = await this.dataSource.transaction(async (manager) => {
      const batch = await this.lockBatch(manager, id);
      this.assertOwner(actor, batch);
      const expired =
        batch.status === ImportBatchStatus.EXPIRED ||
        (EXPIRABLE.includes(batch.status) &&
          batch.expiresAt.getTime() <= Date.now());
      if (expired) {
        if (batch.status !== ImportBatchStatus.EXPIRED)
          await manager.update(
            VocabularyImportBatch,
            { id },
            { status: ImportBatchStatus.EXPIRED },
          );
        return { expired: true as const };
      }
      return { expired: false as const, value: await handler(manager, batch) };
    });
    if (outcome.expired) throw new AppException('IMPORT_BATCH_EXPIRED');
    return outcome.value;
  }

  private async findOrThrow(id: string): Promise<VocabularyImportBatch> {
    const batch = await this.batches.findOneBy({ id });
    if (!batch) throw batchNotFound();
    return batch;
  }

  // ---------------------------------------------------------------- upload

  async upload(
    actor: Principal,
    file: UploadedFileLike | undefined,
    sheet: string | undefined,
  ) {
    if (!file) throw new AppException('IMPORT_FILE_REQUIRED');
    const env = this.config.env;
    const fileName = safeFileName(file.originalname);
    const parsed = await parseUpload(file.buffer, fileName, file.mimetype, {
      maxRows: env.IMPORT_MAX_ROWS,
      sheet,
    });
    const suggested = suggestMapping(parsed.headers);
    const id = randomUUID();
    const expiresAt = new Date(
      Date.now() + env.IMPORT_STAGING_TTL_SECONDS * 1000,
    );
    await this.dataSource.transaction(async (manager) => {
      // Per-admin advisory lock makes the cap check + insert atomic (parallel uploads).
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `import-upload:${actor.id}`,
      ]);
      const active = await manager
        .getRepository(VocabularyImportBatch)
        .createQueryBuilder('batch')
        .where('batch.createdBy = :id', { id: actor.id })
        .andWhere('batch.status IN (:...statuses)', {
          statuses: [...EXPIRABLE, ImportBatchStatus.IMPORTING],
        })
        .andWhere('batch.expiresAt > now()')
        .getCount();
      if (active >= env.IMPORT_MAX_ACTIVE_BATCHES)
        throw new AppException('RATE_LIMIT_EXCEEDED', {
          message:
            'Bạn đang có quá nhiều lô nhập dữ liệu chưa hoàn tất. Vui lòng xác nhận hoặc chờ các lô cũ hết hạn trước khi tải thêm.',
        });
      await manager.insert(VocabularyImportBatch, {
        id,
        fileName,
        fileType: parsed.fileType,
        fileSize: file.size,
        fileHash: parsed.fileHash,
        status: ImportBatchStatus.UPLOADED,
        sheetName: parsed.sheetName,
        detectedColumns: parsed.headers,
        suggestedMapping: suggested,
        mapping: null,
        totalRows: parsed.rows.length,
        validationSummary: null,
        result: null,
        createdBy: actor.id,
        expiresAt,
        validatedAt: null,
        confirmedAt: null,
        startedAt: null,
        completedAt: null,
      });
      // Only normalized staging data is kept; the uploaded binary is never retained.
      for (const part of chunks(parsed.rows))
        await manager.insert(
          VocabularyImportRow,
          part.map((row) => ({
            id: randomUUID(),
            batchId: id,
            rowNumber: row.rowNumber,
            raw: row.values,
            word: null,
            status: ImportRowStatus.PENDING,
            findings: [],
            normalized: null,
          })),
        );
    });
    return {
      importBatchId: id,
      fileName,
      fileType: parsed.fileType,
      fileSize: file.size,
      sheetName: parsed.sheetName,
      detectedColumns: parsed.headers,
      totalRows: parsed.rows.length,
      status: ImportBatchStatus.UPLOADED,
      expiresAt,
      suggestedColumnMapping: suggested,
    };
  }

  // ---------------------------------------------------------------- mapping

  private buildMapping(
    input: SaveMappingDto['mapping'],
    detected: string[],
  ): ImportMapping {
    const errors: FieldError[] = [];
    const mapping: ImportMapping = Object.fromEntries(
      IMPORT_COLUMNS.map((column) => [column, null]),
    );
    const used = new Map<string, string>();
    for (const [target, source] of Object.entries(input)) {
      if (!isImportColumn(target)) {
        errors.push({
          field: `mapping.${target}`,
          code: 'UNKNOWN_TARGET',
          message: `Trường đích '${target}' không được hỗ trợ.`,
        });
        continue;
      }
      if (source === null || source === undefined || source === '') continue;
      if (typeof source !== 'string') {
        errors.push({
          field: `mapping.${target}`,
          code: 'INVALID_TYPE',
          message: 'Tên cột nguồn phải là chuỗi ký tự.',
        });
        continue;
      }
      if (!detected.includes(source)) {
        errors.push({
          field: `mapping.${target}`,
          code: 'UNKNOWN_SOURCE_COLUMN',
          message: `Cột '${source.slice(0, 100)}' không tồn tại trong tệp.`,
        });
        continue;
      }
      const owner = used.get(source);
      if (owner) {
        errors.push({
          field: `mapping.${target}`,
          code: 'DUPLICATE_SOURCE',
          message: `Cột '${source}' đã được ánh xạ cho '${owner}'.`,
        });
        continue;
      }
      used.set(source, target);
      mapping[target] = source;
    }
    if (errors.length > 0)
      throw new AppException('IMPORT_INVALID_MAPPING', { errors });
    const missing = REQUIRED_COLUMNS.filter((column) => !mapping[column]);
    if (missing.length > 0)
      throw new AppException('IMPORT_REQUIRED_COLUMN_MISSING', {
        errors: missing.map((column) => ({
          field: `mapping.${column}`,
          code: 'REQUIRED_FIELD',
          message: `Cột bắt buộc '${column}' chưa được ánh xạ.`,
        })),
      });
    return mapping;
  }

  async saveMapping(actor: Principal, id: string, input: SaveMappingDto) {
    return this.mutate(actor, id, async (manager, batch) => {
      const next = nextStatus(batch.status, 'MAP');
      if (!next) throw this.conflictForStatus(batch.status);
      const mapping = this.buildMapping(input.mapping, batch.detectedColumns);
      await manager.update(
        VocabularyImportBatch,
        { id },
        {
          mapping,
          status: next,
          validationSummary: null,
          validatedAt: null,
        },
      );
      // A new mapping invalidates every earlier validation result.
      await manager
        .createQueryBuilder()
        .update(VocabularyImportRow)
        .set({
          status: ImportRowStatus.PENDING,
          findings: [],
          normalized: null,
          word: null,
        })
        .where('batch_id = :id', { id })
        .execute();
      return {
        batchId: id,
        mapping,
        missingOptionalColumns: OPTIONAL_COLUMNS.filter(
          (column) => !mapping[column],
        ),
        status: next,
        nextAllowedOperation: nextAllowedOperation(next),
      };
    });
  }

  // ---------------------------------------------------------------- validate

  async validate(actor: Principal, id: string) {
    return this.mutate(actor, id, async (manager, batch) => {
      const next = nextStatus(batch.status, 'VALIDATE');
      if (!next || !batch.mapping)
        throw batch.status === ImportBatchStatus.UPLOADED
          ? new AppException('IMPORT_INVALID_MAPPING', {
              message: 'Vui lòng lưu ánh xạ cột trước khi kiểm tra dữ liệu.',
            })
          : this.conflictForStatus(batch.status);
      const mapping = batch.mapping as ResolvedMapping;
      const lookup = await loadCategoryLookup(manager);
      const staged = await manager.getRepository(VocabularyImportRow).find({
        where: { batchId: id },
        order: { rowNumber: 'ASC' },
        take: this.config.env.IMPORT_MAX_ROWS + 1,
      });
      const inputs: PlanInput[] = staged.map((row) => {
        const validation = validateRow(row.rowNumber, row.raw, mapping, lookup);
        return {
          rowNumber: row.rowNumber,
          row: validation.row,
          findings: validation.findings,
        };
      });
      const catalog = await loadCatalog(
        manager,
        inputs.flatMap((input) => (input.row ? [input.row.entryKey] : [])),
      );
      const plan = planImport(inputs, catalog);
      const byNumber = new Map(inputs.map((input) => [input.rowNumber, input]));
      await this.persistRows(
        manager,
        id,
        staged.map((row) => {
          const planned = plan.rows.find(
            (item) => item.rowNumber === row.rowNumber,
          )!;
          const normalized = byNumber.get(row.rowNumber)!.row;
          return {
            id: row.id,
            status: planned.status,
            findings: planned.findings,
            word: normalized?.word ?? null,
            normalized: normalized
              ? { ...normalized, action: planned.action }
              : null,
          };
        }),
      );
      const summary = { ...plan.counts, validatedAt: new Date().toISOString() };
      await manager.update(
        VocabularyImportBatch,
        { id },
        {
          status: next,
          validationSummary: summary,
          validatedAt: new Date(),
        },
      );
      return {
        batchId: id,
        status: next,
        validation: plan.counts,
        nextAllowedOperation: nextAllowedOperation(next),
      };
    });
  }

  /** Bulk row update through one jsonb recordset statement per chunk (no per-row round trips). */
  private async persistRows(
    manager: EntityManager,
    batchId: string,
    updates: Array<{
      id: string;
      status: ImportRowStatus;
      findings: ImportFinding[];
      word: string | null;
      normalized: object | null;
    }>,
  ): Promise<void> {
    for (const part of chunks(updates, 250))
      await manager.query(
        `UPDATE vocabulary_import_rows r
            SET status = v.status,
                findings = v.findings,
                word = v.word,
                normalized = NULLIF(v.normalized, 'null'::jsonb)
           FROM jsonb_to_recordset($1::jsonb) AS v(id uuid, status text, findings jsonb, word text, normalized jsonb)
          WHERE r.id = v.id AND r.batch_id = $2`,
        [JSON.stringify(part), batchId],
      );
  }

  // ---------------------------------------------------------------- reads

  private assertValidated(batch: VocabularyImportBatch): void {
    if (
      batch.status === ImportBatchStatus.UPLOADED ||
      batch.status === ImportBatchStatus.MAPPED
    )
      throw new AppException('IMPORT_NOT_VALIDATED');
  }

  /** Side-effect free: reads staged data only (spec §25.15). */
  async preview(id: string, query: ImportRowsQueryDto) {
    const batch = await this.findOrThrow(id);
    this.assertValidated(batch);
    const creators = await this.creators([batch.createdBy]);
    const rows = await this.queryRows(id, query);
    const eligible = await this.rowsRepository
      .createQueryBuilder('row')
      .select(['row.rowNumber', 'row.word', 'row.normalized', 'row.status'])
      .where('row.batchId = :id', { id })
      .andWhere('row.status IN (:...statuses)', {
        statuses: [ImportRowStatus.VALID, ImportRowStatus.WARNING],
      })
      .orderBy('row.rowNumber', 'ASC')
      .take(this.config.env.IMPORT_MAX_ROWS)
      .getMany();
    const groups = new Map<
      string,
      {
        word: string;
        action: string;
        senses: Map<
          string,
          {
            partOfSpeech: string;
            meaningVi: string;
            isNew: boolean;
            examples: number;
          }
        >;
      }
    >();
    for (const row of eligible) {
      const normalized = row.normalized as
        (NormalizedRow & { action: string }) | null;
      if (!normalized) continue;
      const group = groups.get(normalized.entryKey) ?? {
        word: normalized.word,
        action: 'APPEND',
        senses: new Map(),
      };
      if (normalized.action === 'NEW_ENTRY') group.action = 'CREATE';
      const sense = group.senses.get(normalized.senseKey) ?? {
        partOfSpeech: normalized.partOfSpeech,
        meaningVi: normalized.meaningVi,
        isNew: false,
        examples: 0,
      };
      if (
        normalized.action === 'NEW_ENTRY' ||
        normalized.action === 'NEW_SENSE'
      )
        sense.isNew = true;
      sense.examples += 1;
      group.senses.set(normalized.senseKey, sense);
      groups.set(normalized.entryKey, group);
    }
    return new Paged(
      {
        batch: this.summarize(batch, creators.get(batch.createdBy)),
        validation: batch.validationSummary,
        groups: [...groups.values()].slice(0, 100).map((group) => ({
          word: group.word,
          action: group.action,
          senses: [...group.senses.values()],
        })),
        rows: rows.items,
      },
      rows.meta,
    );
  }

  private async queryRows(id: string, query: ImportRowsQueryDto) {
    const builder = this.rowsRepository
      .createQueryBuilder('row')
      .where('row.batchId = :id', { id });
    if (query.status) {
      if (['IMPORTED', 'SKIPPED', 'FAILED'].includes(query.status))
        builder.andWhere('row.resultStatus = :result', {
          result: query.status,
        });
      else builder.andWhere('row.status = :status', { status: query.status });
    }
    if (query.search)
      builder.andWhere('row.word ILIKE :search', {
        search: likePattern(query.search),
      });
    const total = await builder.clone().getCount();
    const rows = await builder
      .orderBy('row.rowNumber', 'ASC')
      .offset(offsetOf(query))
      .limit(query.limit)
      .getMany();
    const paged = pageResult(
      rows.map((row) => ({
        rowNumber: row.rowNumber,
        word: row.word,
        status: row.status,
        action: (row.normalized as { action?: string } | null)?.action ?? null,
        values: row.raw,
        findings: row.findings,
        result: row.resultStatus
          ? {
              status: row.resultStatus,
              message: row.resultMessage,
              entryId: row.resultEntryId,
              senseId: row.resultSenseId,
              exampleId: row.resultExampleId,
            }
          : null,
      })),
      total,
      query,
      undefined,
      { status: query.status, search: query.search },
    );
    return paged;
  }

  async rows(id: string, query: ImportRowsQueryDto) {
    await this.findOrThrow(id);
    return this.queryRows(id, query);
  }

  async list(query: ImportListQueryDto) {
    const builder = this.batches.createQueryBuilder('batch');
    if (query.status)
      builder.andWhere('batch.status = :status', { status: query.status });
    if (query.fileType)
      builder.andWhere('batch.fileType = :fileType', {
        fileType: query.fileType,
      });
    if (query.search)
      builder.andWhere('batch.fileName ILIKE :search', {
        search: likePattern(query.search),
      });
    if (query.fromDate)
      builder.andWhere('batch.createdAt >= :from', {
        from: new Date(query.fromDate),
      });
    if (query.toDate)
      builder.andWhere('batch.createdAt <= :to', {
        to: new Date(query.toDate),
      });
    const total = await builder.clone().getCount();
    const rows = await builder
      .orderBy(SORT_COLUMNS[query.sortBy], query.sortOrder)
      .addOrderBy('batch.id', 'ASC')
      .offset(offsetOf(query))
      .limit(query.limit)
      .getMany();
    const creators = await this.creators(rows.map((row) => row.createdBy));
    return pageResult(
      rows.map((row) => this.summarize(row, creators.get(row.createdBy))),
      total,
      query,
      { sortBy: query.sortBy, sortOrder: query.sortOrder },
      {
        search: query.search,
        status: query.status,
        fileType: query.fileType,
        fromDate: query.fromDate,
        toDate: query.toDate,
      },
    );
  }

  async get(id: string) {
    const batch = await this.findOrThrow(id);
    const creators = await this.creators([batch.createdBy]);
    return {
      ...this.summarize(batch, creators.get(batch.createdBy)),
      detectedColumns: batch.detectedColumns,
      suggestedColumnMapping: batch.suggestedMapping,
      mapping: batch.mapping,
      validation: batch.validationSummary,
      result: batch.result,
      startedAt: batch.startedAt,
      updatedAt: batch.updatedAt,
      nextAllowedOperation: nextAllowedOperation(batch.status),
    };
  }

  // ---------------------------------------------------------------- error report

  /** Findings and skip/failure messages as CSV/XLSX; values are formula-neutralized in CSV. */
  async errorReport(id: string, query: ErrorReportQueryDto) {
    const batch = await this.findOrThrow(id);
    const rows = await this.rowsRepository
      .createQueryBuilder('row')
      .where('row.batchId = :id', { id })
      .andWhere(
        `(jsonb_array_length(row.findings) > 0 OR row.resultStatus IN ('SKIPPED', 'FAILED'))`,
      )
      .orderBy('row.rowNumber', 'ASC')
      .take(this.config.env.IMPORT_MAX_ROWS)
      .getMany();
    const lines: Array<Array<string | number>> = [];
    for (const row of rows) {
      if (row.findings.length > 0)
        for (const finding of row.findings)
          lines.push([
            row.rowNumber,
            row.word ?? '',
            finding.field,
            finding.originalValue ?? '',
            finding.code,
            finding.message,
            finding.suggestedValue ?? '',
          ]);
      else
        lines.push([
          row.rowNumber,
          row.word ?? '',
          '',
          '',
          `IMPORT_ROW_${row.resultStatus}`,
          row.resultMessage ?? '',
          '',
        ]);
    }
    const format = query.format ?? 'csv';
    const baseName = `import-${batch.id}-errors`;
    if (format === 'xlsx')
      return {
        buffer: await buildTableWorkbook('Errors', REPORT_HEADERS, lines),
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `${baseName}.xlsx`,
      };
    return {
      buffer: toCsv([REPORT_HEADERS, ...lines]),
      type: 'text/csv; charset=utf-8',
      fileName: `${baseName}.csv`,
    };
  }

  /** Mutation access for the confirmation service. */
  runLocked<T>(
    actor: Principal,
    id: string,
    handler: (
      manager: EntityManager,
      batch: VocabularyImportBatch,
    ) => Promise<T>,
  ): Promise<T> {
    return this.mutate(actor, id, handler);
  }

  isTerminalStatus(status: ImportBatchStatus): boolean {
    return isTerminal(status);
  }
}
