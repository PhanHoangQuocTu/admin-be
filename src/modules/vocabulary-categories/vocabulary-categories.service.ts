import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import { AppException } from '../../common/http/app-exception.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import {
  likePattern,
  offsetOf,
  pageResult,
} from '../../common/pagination/pagination.js';
import { normalizeName, slugify } from '../../common/text/normalize.js';
import { RecordStatus } from '../../database/entities/enums.js';
import { VocabularyCategory } from '../../database/entities/vocabulary.entities.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import type { Principal } from '../authorization/auth.decorators.js';
import type {
  CategoriesQueryDto,
  CategoryResponseDto,
  ChangeCategoryStatusDto,
  CreateCategoryDto,
  RestoreCategoryDto,
  UpdateCategoryDto,
} from './dto/category.dto.js';

const SORT_COLUMNS = {
  sortOrder: 'category.sortOrder',
  name: 'category.name',
  slug: 'category.slug',
  status: 'category.status',
  createdAt: 'category.createdAt',
  updatedAt: 'category.updatedAt',
} as const;

interface UsageRow {
  category_id: string;
  sense_count: string;
  entry_count: string;
}

const notFound = () => new AppException('CATEGORY_NOT_FOUND');
const snapshot = (category: VocabularyCategory) => ({
  name: category.name,
  slug: category.slug,
  description: category.description,
  status: category.status,
  sortOrder: category.sortOrder,
});

@Injectable()
export class VocabularyCategoriesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @InjectRepository(VocabularyCategory)
    private readonly categories: Repository<VocabularyCategory>,
  ) {}

  // ---------------------------------------------------------------- reads

  /**
   * Usage semantics (documented in the API): senseCount counts non-archived Senses of
   * non-archived Entries linked to the category; entryCount counts the distinct Entries
   * owning them. One aggregate query covers the whole page (no N+1).
   */
  private async usage(
    ids: string[],
    manager: EntityManager | DataSource = this.dataSource,
  ): Promise<Map<string, { senseCount: number; entryCount: number }>> {
    const result = new Map<
      string,
      { senseCount: number; entryCount: number }
    >();
    if (ids.length === 0) return result;
    const rows: UsageRow[] = await manager.query(
      `SELECT sc.category_id,
              count(*) AS sense_count,
              count(DISTINCT s.entry_id) AS entry_count
         FROM vocabulary_sense_categories sc
         JOIN vocabulary_senses s ON s.id = sc.sense_id AND s.archived_at IS NULL
         JOIN vocabulary_entries e ON e.id = s.entry_id AND e.status <> 'ARCHIVED'
        WHERE sc.category_id = ANY($1::uuid[])
        GROUP BY sc.category_id`,
      [ids],
    );
    for (const row of rows)
      result.set(row.category_id, {
        senseCount: Number(row.sense_count),
        entryCount: Number(row.entry_count),
      });
    return result;
  }

  private toResponse(
    category: VocabularyCategory,
    usage: Map<string, { senseCount: number; entryCount: number }>,
  ): CategoryResponseDto {
    const counts = usage.get(category.id) ?? { senseCount: 0, entryCount: 0 };
    return {
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      status: category.status,
      sortOrder: category.sortOrder,
      senseCount: counts.senseCount,
      entryCount: counts.entryCount,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
      archivedAt: category.archivedAt,
    };
  }

  private async view(
    manager: EntityManager,
    id: string,
  ): Promise<CategoryResponseDto> {
    const category = await manager
      .getRepository(VocabularyCategory)
      .findOneBy({ id });
    if (!category) throw notFound();
    return this.toResponse(category, await this.usage([id], manager));
  }

  async list(query: CategoriesQueryDto) {
    const builder: SelectQueryBuilder<VocabularyCategory> =
      this.categories.createQueryBuilder('category');
    // Archived categories stay out of ordinary lists unless asked for.
    if (query.status)
      builder.where('category.status = :status', { status: query.status });
    else
      builder.where('category.status <> :archived', {
        archived: RecordStatus.ARCHIVED,
      });
    if (query.search)
      builder.andWhere(
        '(category.name ILIKE :search OR category.slug ILIKE :search)',
        { search: likePattern(query.search) },
      );
    const total = await builder.clone().getCount();
    const rows = await builder
      .orderBy(SORT_COLUMNS[query.sortBy], query.sortOrder)
      .addOrderBy('category.id', 'ASC')
      .offset(offsetOf(query))
      .limit(query.limit)
      .getMany();
    const usage = await this.usage(rows.map((row) => row.id));
    return pageResult(
      rows.map((row) => this.toResponse(row, usage)),
      total,
      query,
      { sortBy: query.sortBy, sortOrder: query.sortOrder },
      { search: query.search, status: query.status },
    );
  }

  async get(id: string): Promise<CategoryResponseDto> {
    return this.view(this.dataSource.manager, id);
  }

  /** Active categories for forms/templates (bounded: the catalog is a small controlled list). */
  async listActive(
    manager: EntityManager | DataSource = this.dataSource,
  ): Promise<VocabularyCategory[]> {
    return manager.getRepository(VocabularyCategory).find({
      where: { status: RecordStatus.ACTIVE },
      order: { sortOrder: 'ASC', name: 'ASC' },
      take: 500,
    });
  }

  /**
   * Validates category references for a write. Unknown ids → VOCABULARY_CATEGORY_NOT_FOUND;
   * inactive/archived categories cannot receive NEW associations, while an association that
   * already exists (`existing: true`) may stay until explicitly reassigned. One query for
   * every reference of the payload.
   */
  async assertAssignable(
    manager: EntityManager,
    refs: ReadonlyArray<{ id: string; field: string; existing?: boolean }>,
  ): Promise<void> {
    const unique = [...new Set(refs.map((ref) => ref.id))];
    if (unique.length === 0) return;
    const found = await manager.getRepository(VocabularyCategory).find({
      where: { id: In(unique) },
      // FOR SHARE: a concurrent archive cannot slip in between the check and the link insert.
      lock: { mode: 'pessimistic_read' },
    });
    const byId = new Map(found.map((category) => [category.id, category]));
    for (const ref of refs) {
      const category = byId.get(ref.id);
      if (!category)
        throw new AppException('VOCABULARY_CATEGORY_NOT_FOUND', {
          errors: [
            {
              field: ref.field,
              code: 'CATEGORY_NOT_FOUND',
              message: 'Chủ đề được chọn chưa tồn tại trong hệ thống.',
            },
          ],
        });
      if (category.status !== RecordStatus.ACTIVE && !ref.existing)
        throw new AppException('VOCABULARY_CATEGORY_INACTIVE', {
          errors: [
            {
              field: ref.field,
              code: 'CATEGORY_INACTIVE',
              message: `Chủ đề '${category.name}' đang không hoạt động nên không thể gán mới.`,
            },
          ],
        });
    }
  }

  // ---------------------------------------------------------------- writes

  private async assertUnique(
    manager: EntityManager,
    values: { name?: string; slug?: string },
    exceptId?: string,
  ): Promise<void> {
    const repository = manager.getRepository(VocabularyCategory);
    if (values.slug !== undefined) {
      const clash = await repository.findOneBy({ slug: values.slug });
      if (clash && clash.id !== exceptId)
        throw new AppException('CATEGORY_SLUG_ALREADY_EXISTS', {
          errors: [
            {
              field: 'slug',
              code: 'DUPLICATE_SLUG',
              message: `Slug '${values.slug}' đã tồn tại. Vui lòng chọn slug khác.`,
            },
          ],
        });
    }
    if (values.name !== undefined) {
      const clash = await repository.findOneBy({
        normalizedName: normalizeName(values.name),
      });
      if (clash && clash.id !== exceptId)
        throw new AppException('CATEGORY_ALREADY_EXISTS', {
          errors: [
            {
              field: 'name',
              code: 'DUPLICATE_NAME',
              message: 'Chủ đề này đã tồn tại trong hệ thống.',
            },
          ],
        });
    }
  }

  private resolveSlug(name: string, slug: string | undefined): string {
    const resolved = slug ?? slugify(name);
    if (!resolved || resolved.length < 2)
      throw new AppException('VALIDATION_FAILED', {
        errors: [
          {
            field: 'slug',
            code: 'INVALID_SLUG',
            message:
              'Không thể tạo slug hợp lệ từ tên chủ đề. Vui lòng nhập slug thủ công.',
          },
        ],
      });
    return resolved;
  }

  async create(
    actor: Principal,
    input: CreateCategoryDto,
    meta: RequestMeta,
  ): Promise<CategoryResponseDto> {
    const slug = this.resolveSlug(input.name, input.slug);
    return this.dataSource.transaction(async (manager) => {
      await this.assertUnique(manager, { name: input.name, slug });
      const id = randomUUID();
      const next =
        input.sortOrder ??
        (
          await manager.query<Array<{ next: number }>>(
            'SELECT COALESCE(max(sort_order), 0) + 1 AS next FROM vocabulary_categories',
          )
        )[0]?.next ??
        1;
      await manager.insert(VocabularyCategory, {
        id,
        name: input.name,
        normalizedName: normalizeName(input.name),
        slug,
        description: input.description?.trim() || null,
        status: input.status ?? RecordStatus.ACTIVE,
        sortOrder: next,
        archivedAt: null,
      });
      const created = await this.view(manager, id);
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.CATEGORY_CREATED,
          targetType: 'VOCABULARY_CATEGORY',
          targetId: id,
          meta,
          after: {
            name: created.name,
            slug: created.slug,
            status: created.status,
          },
        },
        manager,
      );
      return created;
    });
  }

  private async lock(
    manager: EntityManager,
    id: string,
  ): Promise<VocabularyCategory> {
    const category = await manager
      .getRepository(VocabularyCategory)
      .createQueryBuilder('category')
      .setLock('pessimistic_write')
      .where('category.id = :id', { id })
      .getOne();
    if (!category) throw notFound();
    return category;
  }

  async update(
    actor: Principal,
    id: string,
    input: UpdateCategoryDto,
    meta: RequestMeta,
  ): Promise<CategoryResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.lock(manager, id);
      if (current.status === RecordStatus.ARCHIVED)
        throw new AppException('CATEGORY_ARCHIVED');
      const before = snapshot(current);
      const patch: Partial<VocabularyCategory> = {};
      if (input.name !== undefined && input.name !== current.name) {
        patch.name = input.name;
        patch.normalizedName = normalizeName(input.name);
      }
      if (input.slug !== undefined && input.slug !== current.slug)
        patch.slug = input.slug;
      if (input.description !== undefined)
        patch.description = input.description?.trim() || null;
      if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
      if (Object.keys(patch).length === 0) return this.view(manager, id);
      await this.assertUnique(
        manager,
        { name: patch.name, slug: patch.slug },
        id,
      );
      // Same row, same id: renaming never touches sense links.
      await manager.update(VocabularyCategory, { id }, patch);
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.CATEGORY_UPDATED,
          targetType: 'VOCABULARY_CATEGORY',
          targetId: id,
          meta,
          before,
          after: { ...before, ...patch },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }

  async changeStatus(
    actor: Principal,
    id: string,
    input: ChangeCategoryStatusDto,
    meta: RequestMeta,
  ): Promise<CategoryResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.lock(manager, id);
      if (current.status === RecordStatus.ARCHIVED)
        throw new AppException('CATEGORY_ARCHIVED');
      if (current.status === input.status)
        throw new AppException('CATEGORY_INVALID_STATUS');
      await manager.update(
        VocabularyCategory,
        { id },
        { status: input.status },
      );
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.CATEGORY_STATUS_CHANGED,
          targetType: 'VOCABULARY_CATEGORY',
          targetId: id,
          meta,
          before: { status: current.status },
          after: { status: input.status },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }

  /** Soft archive: sense links and vocabulary content are preserved (spec §18.5). */
  async archive(
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<CategoryResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.lock(manager, id);
      if (current.status === RecordStatus.ARCHIVED)
        throw new AppException('CATEGORY_ARCHIVED');
      await manager.update(
        VocabularyCategory,
        { id },
        { status: RecordStatus.ARCHIVED, archivedAt: new Date() },
      );
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.CATEGORY_ARCHIVED,
          targetType: 'VOCABULARY_CATEGORY',
          targetId: id,
          meta,
          before: { status: current.status },
          after: { status: RecordStatus.ARCHIVED },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }

  async restore(
    actor: Principal,
    id: string,
    input: RestoreCategoryDto,
    meta: RequestMeta,
  ): Promise<CategoryResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.lock(manager, id);
      if (current.status !== RecordStatus.ARCHIVED)
        throw new AppException('CATEGORY_INVALID_STATUS');
      const status = input.status ?? RecordStatus.ACTIVE;
      await manager.update(
        VocabularyCategory,
        { id },
        { status, archivedAt: null },
      );
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.CATEGORY_RESTORED,
          targetType: 'VOCABULARY_CATEGORY',
          targetId: id,
          meta,
          before: { status: RecordStatus.ARCHIVED },
          after: { status },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }
}
