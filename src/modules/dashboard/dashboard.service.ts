import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CefrLevel } from '../../database/entities/enums.js';
import { CEFR_LABELS } from '../vocabulary/vocabulary.service.js';
import { UNASSIGNED_CEFR } from '../vocabulary/dto/vocabulary.dto.js';

interface OverviewRow {
  total_users: string;
  active_users: string;
  inactive_users: string;
  total_entries: string;
  active_entries: string;
  archived_entries: string;
  total_senses: string;
  unassigned_cefr_senses: string;
}

const count = (value: string | number | null | undefined): number =>
  Number(value ?? 0);

/**
 * Aggregate-only read model: every figure is computed in SQL, nothing is loaded into
 * memory. Definitions (spec §20.2): learner figures exclude administrators and archived
 * users; sense figures only count non-archived senses of non-archived entries.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly dataSource: DataSource) {}

  async overview() {
    const [row] = await this.dataSource.query<OverviewRow[]>(
      `SELECT
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status <> 'ARCHIVED') AS total_users,
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status = 'ACTIVE') AS active_users,
         (SELECT count(*) FROM users WHERE role = 'LEARNER' AND status = 'INACTIVE') AS inactive_users,
         (SELECT count(*) FROM vocabulary_entries WHERE status <> 'ARCHIVED') AS total_entries,
         (SELECT count(*) FROM vocabulary_entries WHERE status = 'ACTIVE') AS active_entries,
         (SELECT count(*) FROM vocabulary_entries WHERE status = 'ARCHIVED') AS archived_entries,
         (SELECT count(*) FROM vocabulary_senses s JOIN vocabulary_entries e ON e.id = s.entry_id
           WHERE s.archived_at IS NULL AND e.status <> 'ARCHIVED') AS total_senses,
         (SELECT count(*) FROM vocabulary_senses s JOIN vocabulary_entries e ON e.id = s.entry_id
           WHERE s.archived_at IS NULL AND e.status <> 'ARCHIVED' AND s.cefr_level IS NULL) AS unassigned_cefr_senses`,
    );
    return {
      totalUsers: count(row?.total_users),
      activeUsers: count(row?.active_users),
      inactiveUsers: count(row?.inactive_users),
      totalVocabularyEntries: count(row?.total_entries),
      activeVocabularyEntries: count(row?.active_entries),
      totalVocabularySenses: count(row?.total_senses),
      unassignedCefrSenses: count(row?.unassigned_cefr_senses),
      archivedVocabularyEntries: count(row?.archived_entries),
    };
  }

  /** Every level plus UNASSIGNED, zero-filled so clients never guess missing buckets. */
  async cefrDistribution() {
    const rows = await this.dataSource.query<
      Array<{ level: string | null; total: string }>
    >(
      `SELECT s.cefr_level AS level, count(*) AS total
         FROM vocabulary_senses s
         JOIN vocabulary_entries e ON e.id = s.entry_id
        WHERE s.archived_at IS NULL AND e.status <> 'ARCHIVED'
        GROUP BY s.cefr_level`,
    );
    const byLevel = new Map(rows.map((row) => [row.level, count(row.total)]));
    const items = [
      ...Object.values(CefrLevel).map((level) => ({
        level: level as string,
        label: CEFR_LABELS[level],
        count: byLevel.get(level) ?? 0,
      })),
      {
        level: UNASSIGNED_CEFR,
        label: 'Chưa gán',
        count: byLevel.get(null) ?? 0,
      },
    ];
    return {
      total: items.reduce((sum, item) => sum + item.count, 0),
      items,
    };
  }

  /** entryCount is DISTINCT entries, so an entry with two senses in one category counts once. */
  async categoryDistribution(limit: number) {
    const rows = await this.dataSource.query<
      Array<{
        id: string;
        name: string;
        slug: string;
        sense_count: string;
        entry_count: string;
      }>
    >(
      `SELECT c.id, c.name, c.slug,
              count(u.sense_id) AS sense_count,
              count(DISTINCT u.entry_id) AS entry_count
         FROM vocabulary_categories c
         LEFT JOIN (
               SELECT sc.category_id, s.id AS sense_id, s.entry_id
                 FROM vocabulary_sense_categories sc
                 JOIN vocabulary_senses s ON s.id = sc.sense_id AND s.archived_at IS NULL
                 JOIN vocabulary_entries e ON e.id = s.entry_id AND e.status <> 'ARCHIVED'
              ) u ON u.category_id = c.id
        WHERE c.status <> 'ARCHIVED'
        GROUP BY c.id, c.name, c.slug
        ORDER BY sense_count DESC, c.name ASC
        LIMIT $1`,
      [limit],
    );
    return rows.map((row) => ({
      categoryId: row.id,
      categoryName: row.name,
      slug: row.slug,
      senseCount: count(row.sense_count),
      entryCount: count(row.entry_count),
    }));
  }

  recentUsers(limit: number) {
    return this.dataSource
      .query<
        Array<{
          id: string;
          full_name: string;
          email: string;
          status: string;
          created_at: Date;
        }>
      >(
        `SELECT id, full_name, email, status, created_at
           FROM users
          WHERE role = 'LEARNER' AND status <> 'ARCHIVED'
          ORDER BY created_at DESC, id ASC
          LIMIT $1`,
        [limit],
      )
      .then((rows) =>
        rows.map((row) => ({
          id: row.id,
          fullName: row.full_name,
          email: row.email,
          status: row.status,
          createdAt: row.created_at,
        })),
      );
  }

  async recentVocabulary(limit: number) {
    const rows = await this.dataSource.query<
      Array<{
        id: string;
        word: string;
        status: string;
        updated_at: Date;
        senses_count: string;
        cefr_levels: Array<string | null>;
      }>
    >(
      `SELECT e.id, e.word, e.status, e.updated_at,
              count(s.id) AS senses_count,
              COALESCE(array_agg(DISTINCT s.cefr_level) FILTER (WHERE s.id IS NOT NULL), '{}') AS cefr_levels
         FROM (SELECT * FROM vocabulary_entries
                WHERE status <> 'ARCHIVED'
                ORDER BY updated_at DESC, id ASC
                LIMIT $1) e
         LEFT JOIN vocabulary_senses s ON s.entry_id = e.id AND s.archived_at IS NULL
        GROUP BY e.id, e.word, e.status, e.updated_at
        ORDER BY e.updated_at DESC, e.id ASC`,
      [limit],
    );
    return rows.map((row) => ({
      id: row.id,
      word: row.word,
      sensesCount: count(row.senses_count),
      cefrLevels: row.cefr_levels,
      status: row.status,
      updatedAt: row.updated_at,
    }));
  }
}
