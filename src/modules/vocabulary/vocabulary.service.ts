import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import {
  AppException,
  type FieldError,
} from '../../common/http/app-exception.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import {
  normalizeExampleEn,
  normalizeExampleVi,
  normalizeMeaning,
  normalizeWord,
} from '../../common/text/normalize.js';
import {
  CefrLevel,
  PART_OF_SPEECH_LABELS,
  PartOfSpeech,
  RecordStatus,
} from '../../database/entities/enums.js';
import {
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { VocabularyCategoriesService } from '../vocabulary-categories/vocabulary-categories.service.js';
import {
  UNASSIGNED_CEFR,
  type BulkVocabularyResultDto,
  type BulkVocabularyStatusDto,
  type ChangeVocabularyStatusDto,
  type CreateVocabularyDto,
  type RestoreVocabularyDto,
  type SenseDto,
  type UpdateSenseDto,
  type UpdateVocabularyDto,
  type VocabularyDetailDto,
  type VocabularyQueryDto,
} from './dto/vocabulary.dto.js';
import {
  cleanNote,
  cleanText,
  duplicateIndexes,
  exampleKey,
  senseKey,
  type SenseInput,
} from './vocabulary-input.js';
import {
  insertEntryAggregate,
  insertExamples,
  insertSense,
  linkCategories,
} from './vocabulary-persistence.js';
import { VocabularyQueries } from './vocabulary.queries.js';

export const CEFR_LABELS: Record<CefrLevel, string> = {
  [CefrLevel.PRE_A1]: 'Pre-A1',
  [CefrLevel.A1]: 'A1',
  [CefrLevel.A2]: 'A2',
  [CefrLevel.B1]: 'B1',
  [CefrLevel.B2]: 'B2',
  [CefrLevel.C1]: 'C1',
  [CefrLevel.C2]: 'C2',
};

const notFound = () => new AppException('VOCABULARY_NOT_FOUND');
const entryAudit = (entry: VocabularyEntry) => ({
  word: entry.word,
  status: entry.status,
  version: entry.version,
});

/** Maps a validated DTO sense to the shared, normalized-ready input shape. */
function toSenseInput(sense: SenseDto | UpdateSenseDto): SenseInput {
  const withIds = sense as UpdateSenseDto;
  return {
    id: withIds.id,
    partOfSpeech: sense.partOfSpeech,
    ipaUS: sense.ipaUS,
    ipaUK: sense.ipaUK ?? null,
    meaningVi: sense.meaningVi,
    cefrLevel: sense.cefrLevel ?? null,
    usageNote: cleanNote(sense.usageNote),
    categoryIds: sense.categoryIds ?? [],
    examples: sense.examples.map((example) => ({
      id: (example as { id?: string }).id,
      exampleEn: example.exampleEn,
      exampleVi: example.exampleVi,
    })),
  };
}

/** Business duplicate rules inside one payload, with precise field paths (spec §12.3-12.4). */
export function assertNoPayloadDuplicates(senses: SenseInput[]): void {
  const senseDuplicates = duplicateIndexes(senses, senseKey);
  if (senseDuplicates.length > 0)
    throw new AppException('VOCABULARY_SENSE_DUPLICATE', {
      errors: senseDuplicates.map((index) => ({
        field: `senses[${index}]`,
        code: 'DUPLICATE_SENSE',
        message:
          'Nghĩa này trùng với một nghĩa khác (cùng loại từ và nghĩa tiếng Việt).',
      })),
    });
  const errors: FieldError[] = [];
  senses.forEach((sense, senseIndex) => {
    for (const index of duplicateIndexes(sense.examples, exampleKey))
      errors.push({
        field: `senses[${senseIndex}].examples[${index}]`,
        code: 'DUPLICATE_EXAMPLE',
        message: 'Câu ví dụ bị trùng trong cùng một nghĩa.',
      });
  });
  if (errors.length > 0)
    throw new AppException('VOCABULARY_EXAMPLE_DUPLICATE', { errors });
}

const sameSenseFields = (
  existing: VocabularySense,
  next: SenseInput,
): boolean =>
  existing.partOfSpeech === next.partOfSpeech &&
  existing.ipaUS === next.ipaUS &&
  existing.ipaUK === next.ipaUK &&
  existing.meaningVi === next.meaningVi &&
  existing.cefrLevel === next.cefrLevel &&
  existing.usageNote === next.usageNote;

@Injectable()
export class VocabularyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly categories: VocabularyCategoriesService,
    private readonly queries: VocabularyQueries,
  ) {}

  // ---------------------------------------------------------------- reads

  list(query: VocabularyQueryDto) {
    return this.queries.list(query);
  }

  async get(id: string): Promise<VocabularyDetailDto> {
    const detail = await this.queries.detail(this.dataSource, id);
    if (!detail) throw notFound();
    return detail;
  }

  /** Metadata for forms and filters (spec §19.1). */
  async options() {
    const categories = await this.categories.listActive();
    return {
      partsOfSpeech: Object.values(PartOfSpeech).map((value) => ({
        value,
        label: PART_OF_SPEECH_LABELS[value],
      })),
      cefrLevels: Object.values(CefrLevel).map((value) => ({
        value,
        label: CEFR_LABELS[value],
      })),
      // Extra filter choice for senses without a level; the stored value is null.
      cefrFilterOptions: [
        ...Object.values(CefrLevel).map((value) => ({
          value: value as string,
          label: CEFR_LABELS[value],
        })),
        { value: UNASSIGNED_CEFR, label: 'Chưa gán' },
      ],
      statuses: [
        RecordStatus.ACTIVE,
        RecordStatus.INACTIVE,
        RecordStatus.ARCHIVED,
      ],
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
      })),
    };
  }

  // ---------------------------------------------------------------- create

  private async assertWordAvailable(
    manager: EntityManager,
    word: string,
    exceptId?: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(VocabularyEntry)
      .findOneBy({ normalizedWord: normalizeWord(word) });
    if (!existing || existing.id === exceptId) return;
    const archived = existing.status === RecordStatus.ARCHIVED;
    throw new AppException('VOCABULARY_ALREADY_EXISTS', {
      errors: [
        {
          field: 'word',
          code: archived ? 'ARCHIVED_DUPLICATE_WORD' : 'DUPLICATE_WORD',
          message: archived
            ? `Từ '${word}' đã tồn tại ở trạng thái lưu trữ. Vui lòng khôi phục từ hiện có thay vì tạo mới.`
            : `Từ '${word}' đã tồn tại. Vui lòng bổ sung nghĩa mới vào từ hiện có.`,
        },
      ],
    });
  }

  async create(
    actor: Principal,
    input: CreateVocabularyDto,
    meta: RequestMeta,
  ): Promise<VocabularyDetailDto> {
    const word = cleanText(input.word);
    const senses = input.senses.map(toSenseInput);
    assertNoPayloadDuplicates(senses);
    return this.dataSource.transaction(async (manager) => {
      await this.assertWordAvailable(manager, word);
      await this.categories.assertAssignable(
        manager,
        senses.flatMap((sense, senseIndex) =>
          sense.categoryIds.map((id, index) => ({
            id,
            field: `senses[${senseIndex}].categoryIds[${index}]`,
          })),
        ),
      );
      const { entryId } = await insertEntryAggregate(
        manager,
        { word, status: input.status ?? RecordStatus.ACTIVE, senses },
        actor.id,
      );
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.VOCABULARY_CREATED,
          targetType: 'VOCABULARY_ENTRY',
          targetId: entryId,
          meta,
          after: {
            word,
            sensesCount: senses.length,
            examplesCount: senses.reduce(
              (total, sense) => total + sense.examples.length,
              0,
            ),
          },
        },
        manager,
      );
      return this.detailOrThrow(manager, entryId);
    });
  }

  private async detailOrThrow(
    manager: EntityManager,
    id: string,
  ): Promise<VocabularyDetailDto> {
    const detail = await this.queries.detail(manager, id);
    if (!detail) throw notFound();
    return detail;
  }

  /**
   * Locks the entry row. Every writer of an entry's children (update, import append,
   * status changes) takes this lock first, which serializes edits per entry.
   */
  private async lockEntry(
    manager: EntityManager,
    id: string,
  ): Promise<VocabularyEntry> {
    const entry = await manager
      .getRepository(VocabularyEntry)
      .createQueryBuilder('entry')
      .setLock('pessimistic_write')
      .where('entry.id = :id', { id })
      .getOne();
    if (!entry) throw notFound();
    return entry;
  }

  private bumpEntry(
    manager: EntityManager,
    ids: string[],
    actorId: string,
    set: Partial<
      Pick<
        VocabularyEntry,
        'word' | 'normalizedWord' | 'status' | 'archivedAt' | 'archivedBy'
      >
    > = {},
  ) {
    return manager
      .createQueryBuilder()
      .update(VocabularyEntry)
      .set({
        ...set,
        updatedBy: actorId,
        version: () => 'version + 1',
      })
      .where('id IN (:...ids)', { ids })
      .execute();
  }

  // ---------------------------------------------------------------- update

  /**
   * PUT = complete aggregate update with optimistic concurrency. Persisted children keep
   * their ids; children omitted from the payload are only removed when listed in
   * `removedSenseIds` / `removedExampleIds` (soft archive) so a partial payload can never
   * delete content silently. Re-adding a removed meaning creates a new record.
   */
  async update(
    actor: Principal,
    id: string,
    input: UpdateVocabularyDto,
    meta: RequestMeta,
  ): Promise<VocabularyDetailDto> {
    const word = cleanText(input.word);
    const senses = input.senses.map(toSenseInput);
    assertNoPayloadDuplicates(senses);
    const removedSenseIds = input.removedSenseIds ?? [];
    return this.dataSource.transaction(async (manager) => {
      const entry = await this.lockEntry(manager, id);
      if (entry.status === RecordStatus.ARCHIVED)
        throw new AppException('VOCABULARY_ARCHIVED');
      if (entry.version !== input.version)
        throw new AppException('RESOURCE_VERSION_CONFLICT');
      const wordChanged = normalizeWord(word) !== entry.normalizedWord;
      if (wordChanged) await this.assertWordAvailable(manager, word, id);

      const existingSenses = await manager.getRepository(VocabularySense).find({
        where: { entryId: id, archivedAt: IsNull() },
        order: { sortOrder: 'ASC', createdAt: 'ASC' },
      });
      const senseById = new Map(
        existingSenses.map((sense) => [sense.id, sense]),
      );
      const senseIds = existingSenses.map((sense) => sense.id);
      const existingExamples = senseIds.length
        ? await manager
            .getRepository(VocabularyExample)
            .find({ where: { senseId: In(senseIds), archivedAt: IsNull() } })
        : [];
      const examplesBySense = new Map<string, VocabularyExample[]>();
      for (const example of existingExamples) {
        const list = examplesBySense.get(example.senseId) ?? [];
        list.push(example);
        examplesBySense.set(example.senseId, list);
      }
      const links = senseIds.length
        ? await manager
            .getRepository(VocabularySenseCategory)
            .find({ where: { senseId: In(senseIds) } })
        : [];
      const linksBySense = new Map<string, Set<string>>();
      for (const link of links) {
        const set = linksBySense.get(link.senseId) ?? new Set<string>();
        set.add(link.categoryId);
        linksBySense.set(link.senseId, set);
      }

      this.assertOwnership(
        senses,
        removedSenseIds,
        senseById,
        examplesBySense,
        input.senses,
      );
      await this.categories.assertAssignable(
        manager,
        senses.flatMap((sense, senseIndex) =>
          sense.categoryIds.map((categoryId, index) => ({
            id: categoryId,
            field: `senses[${senseIndex}].categoryIds[${index}]`,
            existing: sense.id
              ? linksBySense.get(sense.id)?.has(categoryId) === true
              : false,
          })),
        ),
      );

      let changed = wordChanged || entry.word !== word;
      const before = entryAudit(entry);

      // 1. Soft-remove declared children first so their identities are free for reuse.
      if (removedSenseIds.length > 0) {
        changed = true;
        await manager.update(
          VocabularySense,
          { id: In(removedSenseIds) },
          { archivedAt: new Date() },
        );
      }
      const removedExamples = input.senses.flatMap(
        (sense) => sense.removedExampleIds ?? [],
      );
      if (removedExamples.length > 0) {
        changed = true;
        await manager.update(
          VocabularyExample,
          { id: In(removedExamples) },
          { archivedAt: new Date() },
        );
      }

      // 2. Persisted senses whose identity changes are parked on a unique temporary key
      //    first, so swapping meanings between senses cannot trip the unique index.
      const persisted = senses
        .map((sense, index) => ({ sense, index }))
        .filter((item) => item.sense.id !== undefined);
      const identityChanged = persisted.filter(({ sense }) => {
        const current = senseById.get(sense.id!)!;
        return (
          current.partOfSpeech !== sense.partOfSpeech ||
          current.normalizedMeaningVi !== normalizeMeaning(sense.meaningVi)
        );
      });
      for (const { sense } of identityChanged)
        await manager.update(
          VocabularySense,
          { id: sense.id! },
          { normalizedMeaningVi: `tmp:${sense.id}` },
        );

      for (const { sense, index } of persisted) {
        const current = senseById.get(sense.id!)!;
        const fieldsChanged = !sameSenseFields(current, sense);
        const orderChanged = current.sortOrder !== index;
        if (fieldsChanged || orderChanged) {
          changed = true;
          await manager.update(
            VocabularySense,
            { id: sense.id! },
            {
              partOfSpeech: sense.partOfSpeech,
              ipaUS: sense.ipaUS,
              ipaUK: sense.ipaUK,
              meaningVi: sense.meaningVi,
              normalizedMeaningVi: normalizeMeaning(sense.meaningVi),
              cefrLevel: sense.cefrLevel,
              usageNote: sense.usageNote,
              sortOrder: index,
            },
          );
        }
        changed =
          (await this.syncCategories(
            manager,
            sense.id!,
            linksBySense.get(sense.id!) ?? new Set(),
            sense.categoryIds,
          )) || changed;
        changed =
          (await this.syncExamples(
            manager,
            sense.id!,
            examplesBySense.get(sense.id!) ?? [],
            sense.examples,
          )) || changed;
      }

      // 3. Brand-new senses.
      for (const [index, sense] of senses.entries()) {
        if (sense.id) continue;
        changed = true;
        await insertSense(manager, id, sense, index);
      }

      if (changed)
        await this.bumpEntry(manager, [id], actor.id, {
          word,
          normalizedWord: normalizeWord(word),
        });
      const detail = await this.detailOrThrow(manager, id);
      if (changed)
        await this.audit.record(
          {
            actorId: actor.id,
            action: AuditAction.VOCABULARY_UPDATED,
            targetType: 'VOCABULARY_ENTRY',
            targetId: id,
            meta,
            before,
            after: { word, status: detail.status, version: detail.version },
          },
          manager,
        );
      return detail;
    });
  }

  /** Rejects foreign/duplicate child ids and undeclared removals with precise paths. */
  private assertOwnership(
    senses: SenseInput[],
    removedSenseIds: string[],
    senseById: Map<string, VocabularySense>,
    examplesBySense: Map<string, VocabularyExample[]>,
    dto: UpdateSenseDto[],
  ): void {
    const errors: FieldError[] = [];
    const seenSenseIds = new Set<string>();
    senses.forEach((sense, senseIndex) => {
      if (!sense.id) {
        if ((dto[senseIndex]?.removedExampleIds ?? []).length > 0)
          errors.push({
            field: `senses[${senseIndex}].removedExampleIds`,
            code: 'NOT_ALLOWED_FOR_NEW_SENSE',
            message: 'Nghĩa mới chưa có ví dụ nào để xóa.',
          });
        return;
      }
      if (!senseById.has(sense.id))
        errors.push({
          field: `senses[${senseIndex}].id`,
          code: 'FOREIGN_SENSE',
          message: 'Nghĩa không thuộc từ vựng này hoặc đã bị xóa.',
        });
      if (seenSenseIds.has(sense.id))
        errors.push({
          field: `senses[${senseIndex}].id`,
          code: 'DUPLICATE_ID',
          message: 'Mã nghĩa bị lặp trong dữ liệu gửi lên.',
        });
      seenSenseIds.add(sense.id);
      if (!senseById.has(sense.id)) return;
      const owned = new Map(
        (examplesBySense.get(sense.id) ?? []).map((example) => [
          example.id,
          example,
        ]),
      );
      const removedExamples = new Set(dto[senseIndex]?.removedExampleIds ?? []);
      const seenExampleIds = new Set<string>();
      sense.examples.forEach((example, exampleIndex) => {
        if (!example.id) return;
        if (!owned.has(example.id))
          errors.push({
            field: `senses[${senseIndex}].examples[${exampleIndex}].id`,
            code: 'FOREIGN_EXAMPLE',
            message: 'Ví dụ không thuộc nghĩa này hoặc đã bị xóa.',
          });
        if (seenExampleIds.has(example.id))
          errors.push({
            field: `senses[${senseIndex}].examples[${exampleIndex}].id`,
            code: 'DUPLICATE_ID',
            message: 'Mã ví dụ bị lặp trong dữ liệu gửi lên.',
          });
        if (removedExamples.has(example.id))
          errors.push({
            field: `senses[${senseIndex}].examples[${exampleIndex}].id`,
            code: 'REMOVED_AND_KEPT',
            message: 'Ví dụ vừa được giữ lại vừa bị yêu cầu xóa.',
          });
        seenExampleIds.add(example.id);
      });
      [...removedExamples].forEach((exampleId, removedIndex) => {
        if (!owned.has(exampleId))
          errors.push({
            field: `senses[${senseIndex}].removedExampleIds[${removedIndex}]`,
            code: 'FOREIGN_EXAMPLE',
            message: 'Ví dụ không thuộc nghĩa này hoặc đã bị xóa.',
          });
      });
      for (const exampleId of owned.keys())
        if (!seenExampleIds.has(exampleId) && !removedExamples.has(exampleId))
          errors.push({
            field: `senses[${senseIndex}].examples`,
            code: 'UNDECLARED_EXAMPLE_REMOVAL',
            message: `Ví dụ ${exampleId} có trong hệ thống nhưng không có trong dữ liệu gửi lên. Hãy gửi kèm hoặc khai báo trong removedExampleIds.`,
          });
    });
    removedSenseIds.forEach((senseId, index) => {
      if (!senseById.has(senseId))
        errors.push({
          field: `removedSenseIds[${index}]`,
          code: 'FOREIGN_SENSE',
          message: 'Nghĩa không thuộc từ vựng này hoặc đã bị xóa.',
        });
      if (seenSenseIds.has(senseId))
        errors.push({
          field: `removedSenseIds[${index}]`,
          code: 'REMOVED_AND_KEPT',
          message: 'Nghĩa vừa được giữ lại vừa bị yêu cầu xóa.',
        });
    });
    for (const senseId of senseById.keys())
      if (!seenSenseIds.has(senseId) && !removedSenseIds.includes(senseId))
        errors.push({
          field: 'senses',
          code: 'UNDECLARED_SENSE_REMOVAL',
          message: `Nghĩa ${senseId} có trong hệ thống nhưng không có trong dữ liệu gửi lên. Hãy gửi kèm hoặc khai báo trong removedSenseIds.`,
        });
    if (errors.length > 0)
      throw new AppException('VALIDATION_FAILED', { errors });
  }

  private async syncCategories(
    manager: EntityManager,
    senseId: string,
    current: Set<string>,
    next: string[],
  ): Promise<boolean> {
    const wanted = new Set(next);
    const removed = [...current].filter((id) => !wanted.has(id));
    const added = next.filter((id) => !current.has(id));
    if (removed.length > 0)
      await manager.delete(VocabularySenseCategory, {
        senseId,
        categoryId: In(removed),
      });
    await linkCategories(manager, senseId, added);
    return removed.length > 0 || added.length > 0;
  }

  /** Keeps ids of persisted examples, inserts new ones, applies display order. */
  private async syncExamples(
    manager: EntityManager,
    senseId: string,
    existing: VocabularyExample[],
    next: SenseInput['examples'],
  ): Promise<boolean> {
    let changed = false;
    const byId = new Map(existing.map((example) => [example.id, example]));
    const updates = next
      .map((example, index) => ({ example, index }))
      .filter((item) => item.example.id !== undefined)
      .filter(({ example, index }) => {
        const current = byId.get(example.id!)!;
        return (
          current.exampleEn !== example.exampleEn ||
          current.exampleVi !== example.exampleVi ||
          current.sortOrder !== index
        );
      });
    const identityChanged = updates.filter(({ example }) => {
      const current = byId.get(example.id!)!;
      return (
        current.normalizedExampleEn !== normalizeExampleEn(example.exampleEn) ||
        current.normalizedExampleVi !== normalizeExampleVi(example.exampleVi)
      );
    });
    for (const { example } of identityChanged)
      await manager.update(
        VocabularyExample,
        { id: example.id! },
        { normalizedExampleEn: `tmp:${example.id}` },
      );
    for (const { example, index } of updates) {
      changed = true;
      await manager.update(
        VocabularyExample,
        { id: example.id! },
        {
          exampleEn: example.exampleEn,
          exampleVi: example.exampleVi,
          normalizedExampleEn: normalizeExampleEn(example.exampleEn),
          normalizedExampleVi: normalizeExampleVi(example.exampleVi),
          sortOrder: index,
        },
      );
    }
    for (const [index, example] of next.entries()) {
      if (example.id) continue;
      changed = true;
      await insertExamples(manager, senseId, [example], index);
    }
    return changed;
  }

  // ---------------------------------------------------------------- status

  async changeStatus(
    actor: Principal,
    id: string,
    input: ChangeVocabularyStatusDto,
    meta: RequestMeta,
  ): Promise<VocabularyDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await this.lockEntry(manager, id);
      if (entry.status === RecordStatus.ARCHIVED)
        throw new AppException('VOCABULARY_ARCHIVED');
      if (entry.status === input.status)
        throw new AppException('VOCABULARY_INVALID_STATUS');
      await this.bumpEntry(manager, [id], actor.id, { status: input.status });
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.VOCABULARY_STATUS_CHANGED,
          targetType: 'VOCABULARY_ENTRY',
          targetId: id,
          meta,
          before: { status: entry.status },
          after: { status: input.status },
        },
        manager,
      );
      return this.detailOrThrow(manager, id);
    });
  }

  /** Soft delete: entry, senses, examples and category links all stay in place. */
  async archive(
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<VocabularyDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await this.lockEntry(manager, id);
      if (entry.status === RecordStatus.ARCHIVED)
        throw new AppException('VOCABULARY_ARCHIVED');
      await this.bumpEntry(manager, [id], actor.id, {
        status: RecordStatus.ARCHIVED,
        archivedAt: new Date(),
        archivedBy: actor.id,
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.VOCABULARY_ARCHIVED,
          targetType: 'VOCABULARY_ENTRY',
          targetId: id,
          meta,
          before: entryAudit(entry),
          after: { status: RecordStatus.ARCHIVED },
        },
        manager,
      );
      return this.detailOrThrow(manager, id);
    });
  }

  async restore(
    actor: Principal,
    id: string,
    input: RestoreVocabularyDto,
    meta: RequestMeta,
  ): Promise<VocabularyDetailDto> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await this.lockEntry(manager, id);
      if (entry.status !== RecordStatus.ARCHIVED)
        throw new AppException('VOCABULARY_INVALID_STATUS');
      const status = input.status ?? RecordStatus.ACTIVE;
      await this.bumpEntry(manager, [id], actor.id, {
        status,
        archivedAt: null,
        archivedBy: null,
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.VOCABULARY_RESTORED,
          targetType: 'VOCABULARY_ENTRY',
          targetId: id,
          meta,
          before: { status: RecordStatus.ARCHIVED },
          after: { status },
        },
        manager,
      );
      return this.detailOrThrow(manager, id);
    });
  }

  /** All-or-nothing ACTIVE↔INACTIVE for up to 100 entries, rows locked in id order. */
  async bulkStatus(
    actor: Principal,
    input: BulkVocabularyStatusDto,
    meta: RequestMeta,
  ): Promise<BulkVocabularyResultDto> {
    return this.dataSource.transaction(async (manager) => {
      const entries = await manager
        .getRepository(VocabularyEntry)
        .createQueryBuilder('entry')
        .setLock('pessimistic_write')
        .where('entry.id IN (:...ids)', { ids: input.ids })
        .orderBy('entry.id', 'ASC')
        .getMany();
      const found = new Set(entries.map((entry) => entry.id));
      const missing = input.ids.flatMap((id, index) =>
        found.has(id)
          ? []
          : [
              {
                field: `ids[${index}]`,
                code: 'VOCABULARY_NOT_FOUND',
                message: 'Không tìm thấy từ vựng.',
              },
            ],
      );
      if (missing.length > 0)
        throw new AppException('VOCABULARY_NOT_FOUND', { errors: missing });
      if (entries.some((entry) => entry.status === RecordStatus.ARCHIVED))
        throw new AppException('VOCABULARY_ARCHIVED');
      const changing = entries.filter((entry) => entry.status !== input.status);
      const updatedIds = changing.map((entry) => entry.id);
      if (updatedIds.length > 0)
        await this.bumpEntry(manager, updatedIds, actor.id, {
          status: input.status,
        });
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.VOCABULARY_STATUS_CHANGED,
          targetType: 'VOCABULARY_ENTRY',
          targetId: null,
          meta,
          after: { status: input.status },
          metadata: { updatedIds, bulk: true },
        },
        manager,
      );
      return { affectedCount: updatedIds.length, updatedIds };
    });
  }
}
