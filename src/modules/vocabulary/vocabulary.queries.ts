import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import {
  likePattern,
  offsetOf,
  pageResult,
} from '../../common/pagination/pagination.js';
import {
  normalizeMeaning,
  normalizeWord,
} from '../../common/text/normalize.js';
import {
  CefrLevel,
  PART_OF_SPEECH_LABELS,
  RecordStatus,
} from '../../database/entities/enums.js';
import {
  VocabularyCategory,
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import {
  UNASSIGNED_CEFR,
  type CategoryRefDto,
  type VocabularyDetailDto,
  type VocabularyQueryDto,
  type VocabularySummaryDto,
} from './dto/vocabulary.dto.js';

const SORT_COLUMNS = {
  word: 'entry.normalizedWord',
  createdAt: 'entry.createdAt',
  updatedAt: 'entry.updatedAt',
  status: 'entry.status',
} as const;

type Reader = EntityManager | DataSource;

interface CategoryLink {
  senseId: string;
  category: CategoryRefDto & { status: RecordStatus };
}

/** Read-side projections: bounded queries, no N+1 (one query per level for a whole page). */
@Injectable()
export class VocabularyQueries {
  constructor(private readonly dataSource: DataSource) {}

  private async categoryLinks(
    reader: Reader,
    senseIds: string[],
  ): Promise<Map<string, CategoryLink['category'][]>> {
    const bySense = new Map<string, CategoryLink['category'][]>();
    if (senseIds.length === 0) return bySense;
    const rows = await reader
      .getRepository(VocabularySenseCategory)
      .createQueryBuilder('link')
      .innerJoin(
        VocabularyCategory,
        'category',
        'category.id = link.categoryId',
      )
      .select([
        'link.senseId AS "senseId"',
        'category.id AS id',
        'category.name AS name',
        'category.slug AS slug',
        'category.status AS status',
        'category.sortOrder AS "sortOrder"',
      ])
      .where('link.senseId IN (:...senseIds)', { senseIds })
      .orderBy('category.sortOrder', 'ASC')
      .addOrderBy('category.name', 'ASC')
      .getRawMany<{
        senseId: string;
        id: string;
        name: string;
        slug: string;
        status: RecordStatus;
      }>();
    for (const row of rows) {
      const list = bySense.get(row.senseId) ?? [];
      list.push({
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
      });
      bySense.set(row.senseId, list);
    }
    return bySense;
  }

  private toRef(category: CategoryLink['category']): CategoryRefDto {
    return { id: category.id, name: category.name, slug: category.slug };
  }

  /** Full aggregate with every active Sense/Example in display order and stable ids. */
  async detail(
    reader: Reader,
    id: string,
  ): Promise<VocabularyDetailDto | null> {
    const entry = await reader.getRepository(VocabularyEntry).findOneBy({ id });
    if (!entry) return null;
    const active = await reader.getRepository(VocabularySense).find({
      where: { entryId: id, archivedAt: IsNull() },
      order: { sortOrder: 'ASC', createdAt: 'ASC', id: 'ASC' },
    });
    const senseIds = active.map((sense) => sense.id);
    const examples = senseIds.length
      ? await reader
          .getRepository(VocabularyExample)
          .createQueryBuilder('example')
          .where('example.senseId IN (:...senseIds)', { senseIds })
          .andWhere('example.archivedAt IS NULL')
          .orderBy('example.sortOrder', 'ASC')
          .addOrderBy('example.createdAt', 'ASC')
          .addOrderBy('example.id', 'ASC')
          .getMany()
      : [];
    const categories = await this.categoryLinks(reader, senseIds);
    return {
      id: entry.id,
      word: entry.word,
      status: entry.status,
      version: entry.version,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      archivedAt: entry.archivedAt,
      senses: active.map((sense) => ({
        id: sense.id,
        partOfSpeech: sense.partOfSpeech,
        partOfSpeechLabel: PART_OF_SPEECH_LABELS[sense.partOfSpeech],
        ipaUS: sense.ipaUS,
        ipaUK: sense.ipaUK,
        meaningVi: sense.meaningVi,
        cefrLevel: sense.cefrLevel,
        // Historical links stay visible even when a category was deactivated/archived.
        categories: (categories.get(sense.id) ?? []).map((category) =>
          this.toRef(category),
        ),
        usageNote: sense.usageNote,
        sortOrder: sense.sortOrder,
        examples: examples
          .filter((example) => example.senseId === sense.id)
          .map((example) => ({
            id: example.id,
            exampleEn: example.exampleEn,
            exampleVi: example.exampleVi,
            sortOrder: example.sortOrder,
          })),
      })),
    };
  }

  /** Summary rows for a page of entries using two bounded queries. */
  async summaries(
    reader: Reader,
    entries: VocabularyEntry[],
  ): Promise<VocabularySummaryDto[]> {
    const entryIds = entries.map((entry) => entry.id);
    const senses = entryIds.length
      ? await reader
          .getRepository(VocabularySense)
          .createQueryBuilder('sense')
          .where('sense.entryId IN (:...entryIds)', { entryIds })
          .andWhere('sense.archivedAt IS NULL')
          .orderBy('sense.sortOrder', 'ASC')
          .addOrderBy('sense.createdAt', 'ASC')
          .addOrderBy('sense.id', 'ASC')
          .getMany()
      : [];
    const categories = await this.categoryLinks(
      reader,
      senses.map((sense) => sense.id),
    );
    return entries.map((entry) => {
      const own = senses.filter((sense) => sense.entryId === entry.id);
      const refs = new Map<string, CategoryRefDto>();
      for (const sense of own)
        for (const category of categories.get(sense.id) ?? [])
          refs.set(category.id, this.toRef(category));
      // Multiple pronunciations = senses disagree on the US IPA or on a provided UK IPA.
      const usIpa = new Set(own.map((sense) => sense.ipaUS));
      const ukIpa = new Set(
        own.flatMap((sense) => (sense.ipaUK ? [sense.ipaUK] : [])),
      );
      return {
        id: entry.id,
        word: entry.word,
        status: entry.status,
        sensesCount: own.length,
        uniquePartsOfSpeech: [
          ...new Set(own.map((sense) => sense.partOfSpeech)),
        ],
        cefrLevels: [...new Set(own.map((sense) => sense.cefrLevel))],
        categories: [...refs.values()],
        primaryIPA: own[0]?.ipaUS ?? null,
        hasMultiplePronunciations: usIpa.size > 1 || ukIpa.size > 1,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        version: entry.version,
      };
    });
  }

  async list(query: VocabularyQueryDto) {
    const builder = this.dataSource
      .getRepository(VocabularyEntry)
      .createQueryBuilder('entry');
    // Archived entries stay out of normal lists unless explicitly requested.
    if (query.status)
      builder.where('entry.status = :status', { status: query.status });
    else
      builder.where('entry.status <> :archived', {
        archived: RecordStatus.ARCHIVED,
      });
    if (query.search) {
      builder.andWhere(
        `(entry.normalizedWord LIKE :word OR EXISTS (
           SELECT 1 FROM vocabulary_senses ms
            WHERE ms.entry_id = entry.id AND ms.archived_at IS NULL
              AND ms.normalized_meaning_vi LIKE :meaning))`,
        {
          word: likePattern(normalizeWord(query.search)),
          meaning: likePattern(normalizeMeaning(query.search)),
        },
      );
    }
    this.applySenseFilters(builder, query);
    const total = await builder.clone().getCount();
    const entries = await builder
      .orderBy(SORT_COLUMNS[query.sortBy], query.sortOrder)
      .addOrderBy('entry.id', 'ASC')
      .offset(offsetOf(query))
      .limit(query.limit)
      .getMany();
    return pageResult(
      await this.summaries(this.dataSource, entries),
      total,
      query,
      { sortBy: query.sortBy, sortOrder: query.sortOrder },
      {
        search: query.search,
        status: query.status,
        partOfSpeech: query.partOfSpeech,
        categoryIds: query.categoryIds,
        cefrLevels: query.cefrLevels,
      },
    );
  }

  /**
   * Part of speech, CEFR and category filters must hold on ONE active Sense
   * (a NOUN@A1 + VERB@B2 entry does not match VERB + A1).
   */
  private applySenseFilters(
    builder: ReturnType<
      ReturnType<DataSource['getRepository']>['createQueryBuilder']
    >,
    query: VocabularyQueryDto,
  ): void {
    const conditions = ['fs.entry_id = entry.id', 'fs.archived_at IS NULL'];
    const parameters: Record<string, unknown> = {};
    if (query.partOfSpeech?.length) {
      conditions.push('fs.part_of_speech IN (:...filterPos)');
      parameters.filterPos = query.partOfSpeech;
    }
    if (query.cefrLevels?.length) {
      const levels = query.cefrLevels.filter(
        (level) => level !== UNASSIGNED_CEFR,
      ) as CefrLevel[];
      const parts: string[] = [];
      if (levels.length) {
        parts.push('fs.cefr_level IN (:...filterCefr)');
        parameters.filterCefr = levels;
      }
      if (query.cefrLevels.includes(UNASSIGNED_CEFR))
        parts.push('fs.cefr_level IS NULL');
      conditions.push(`(${parts.join(' OR ')})`);
    }
    if (query.categoryIds?.length) {
      conditions.push(
        `EXISTS (SELECT 1 FROM vocabulary_sense_categories fsc
                  WHERE fsc.sense_id = fs.id AND fsc.category_id IN (:...filterCategories))`,
      );
      parameters.filterCategories = query.categoryIds;
    }
    if (conditions.length === 2) return;
    builder.andWhere(
      `EXISTS (SELECT 1 FROM vocabulary_senses fs WHERE ${conditions.join(' AND ')})`,
      parameters,
    );
  }
}
