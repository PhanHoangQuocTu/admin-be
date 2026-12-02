import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppException } from '../../common/http/app-exception.js';
import { Role } from '../../database/entities/enums.js';
import {
  decodeAuditCursor,
  encodeAuditCursor,
  epochMicros,
  invalidAuditFilter,
} from './audit-cursor.js';
import {
  ACTION_GROUP,
  type AuditAccountDto,
  type AuditDetailDto,
  type AuditPageDto,
  type AuditQueryDto,
  type AuditSummaryDto,
} from './audit-history.dto.js';
import { AuditAction, type AuditActionKey } from './audit.service.js';

const PUBLIC_FIELDS = ['fullName', 'email', 'role', 'status'] as const;
type PublicField = (typeof PUBLIC_FIELDS)[number];

interface SummaryRow {
  id: string;
  createdAt: string;
  action: AuditActionKey;
  actorId: string | null;
  actorSnapshot: string | null;
  actorCurrent: string | null;
  targetId: string | null;
  targetSnapshot: string | null;
  targetCurrent: string | null;
  createdRole: string | null;
  affectedCount: number;
}

interface DetailRow extends SummaryRow {
  requestId: string | null;
  reason: string | null;
  affectedIds: string[];
  before: Record<PublicField, string | null>;
  after: Record<PublicField, string | null>;
}

// All identifiers and JSON keys come from constants. Filter values are bound below.
// Check JSON types before extracting text so nested legacy objects cannot escape as strings.
function jsonString(column: string, key: string): string {
  return `CASE WHEN jsonb_typeof(l.${column}->'${key}') = 'string' THEN l.${column}->>'${key}' END`;
}

const UUID_PATTERN =
  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
const TARGET_UUID = `CASE WHEN l.target_id ~* '${UUID_PATTERN}' THEN l.target_id::uuid END`;
const VERIFIED_ACTOR = `l.action NOT IN ('LOGIN_FAILURE', 'REFRESH_REUSE_DETECTED')`;
const BULK_EVENT = `l.target_id IS NULL AND l.action = 'USER_STATUS_CHANGED' AND jsonb_typeof(l.metadata->'updatedIds') = 'array'`;
const BULK_IDS = `ARRAY(SELECT DISTINCT lower(entry #>> '{}') AS id
  FROM jsonb_array_elements(l.metadata->'updatedIds') AS entry
  WHERE jsonb_typeof(entry) = 'string' AND (entry #>> '{}') ~* '${UUID_PATTERN}' ORDER BY id)`;
const SUMMARY_COLUMNS = `
  l.id, to_char(l.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt",
  l.action,
  CASE WHEN ${VERIFIED_ACTOR} THEN l.actor_id END AS "actorId",
  ${jsonString('metadata', 'actorName')} AS "actorSnapshot", actor.full_name AS "actorCurrent",
  ${TARGET_UUID} AS "targetId", target.full_name AS "targetCurrent",
  COALESCE(NULLIF(${jsonString('metadata', 'targetName')}, ''),
    CASE WHEN l.action IN ('USER_CREATED','USER_UPDATED') THEN ${jsonString('after_value', 'fullName')} END) AS "targetSnapshot",
  CASE WHEN l.action = 'USER_CREATED' THEN ${jsonString('after_value', 'role')} END AS "createdRole",
  CASE WHEN ${BULK_EVENT} THEN cardinality(${BULK_IDS})
    WHEN ${TARGET_UUID} IS NOT NULL THEN 1 ELSE 0 END AS "affectedCount"`;

function publicValues(column: 'before_value' | 'after_value'): string {
  return `jsonb_build_object(${PUBLIC_FIELDS.map((field) => `'${field}', ${jsonString(column, field)}`).join(', ')})`;
}

const DETAIL_COLUMNS = `
  l.request_id AS "requestId", ${jsonString('metadata', 'reason')} AS reason,
  CASE WHEN ${BULK_EVENT} THEN ${BULK_IDS} WHEN ${TARGET_UUID} IS NOT NULL THEN ARRAY[l.target_id] ELSE ARRAY[]::text[] END AS "affectedIds",
  ${publicValues('before_value')} AS before, ${publicValues('after_value')} AS after`;

const ACCOUNT_JOINS = `FROM audit_logs l
  LEFT JOIN users actor ON ${VERIFIED_ACTOR} AND actor.id = l.actor_id
  LEFT JOIN users target ON target.id = ${TARGET_UUID}`;

function account(
  id: string | null,
  snapshot: string | null,
  current: string | null,
): AuditAccountDto | null {
  if (!id) return null;
  if (snapshot) return { id, name: snapshot, nameSource: 'snapshot' };
  return { id, name: current || null, nameSource: current ? 'current' : null };
}

function summary(row: SummaryRow) {
  return {
    id: row.id,
    createdAt: row.createdAt,
    action: row.action,
    group: ACTION_GROUP[row.action],
    actor: account(row.actorId, row.actorSnapshot, row.actorCurrent),
    target: account(row.targetId, row.targetSnapshot, row.targetCurrent),
    createdRole:
      Object.values(Role).find((role) => role === row.createdRole) ?? null,
    affectedCount: row.affectedCount,
  } satisfies AuditSummaryDto;
}

@Injectable()
export class AuditHistoryRepository {
  constructor(private readonly source: DataSource) {}

  async list(query: AuditQueryDto): Promise<AuditPageDto> {
    if (
      query.from &&
      query.to &&
      epochMicros(query.from) >= epochMicros(query.to)
    )
      throw invalidAuditFilter(
        'to',
        'Thời điểm kết thúc phải sau thời điểm bắt đầu.',
      );
    if (
      query.action &&
      query.group &&
      ACTION_GROUP[query.action] !== query.group
    )
      throw invalidAuditFilter('action', 'Thao tác không thuộc nhóm đã chọn.');

    const actions = query.action
      ? [query.action]
      : Object.values(AuditAction).filter(
          (action) => !query.group || ACTION_GROUP[action] === query.group,
        );
    const params: unknown[] = [actions];
    const bind = (value: unknown) => '$' + params.push(value);
    const filters = ["l.target_type = 'USER'", 'l.action = ANY($1::varchar[])'];
    if (query.actorId)
      filters.push(VERIFIED_ACTOR, `l.actor_id = ${bind(query.actorId)}::uuid`);
    if (query.targetId) {
      const target = bind(query.targetId.toLowerCase());
      filters.push(
        `(l.target_id = ${target} OR (${BULK_EVENT} AND (l.metadata->'updatedIds') @> jsonb_build_array(${target}::text)))`,
      );
    }
    if (query.from)
      filters.push(`l.created_at >= ${bind(query.from)}::timestamptz`);
    if (query.to) filters.push(`l.created_at < ${bind(query.to)}::timestamptz`);
    if (query.cursor) {
      const cursor = decodeAuditCursor(query.cursor);
      filters.push(
        `(l.created_at,l.id) < (${bind(cursor.createdAt)}::timestamptz,${bind(cursor.id)}::uuid)`,
      );
    }
    const rows = await this.source.query<SummaryRow[]>(
      `SELECT ${SUMMARY_COLUMNS} ${ACCOUNT_JOINS} WHERE ${filters.join(' AND ')}
       ORDER BY l.created_at DESC, l.id DESC LIMIT ${bind(query.limit + 1)}`,
      params,
    );
    const items = rows.slice(0, query.limit).map(summary);
    const last = items.at(-1);
    return {
      items,
      nextCursor:
        last && rows.length > query.limit ? encodeAuditCursor(last) : null,
    };
  }

  async detail(id: string): Promise<AuditDetailDto> {
    const [row] = await this.source.query<DetailRow[]>(
      `SELECT ${SUMMARY_COLUMNS}, ${DETAIL_COLUMNS} ${ACCOUNT_JOINS}
       WHERE l.id = $1::uuid AND l.target_type = 'USER' AND l.action = ANY($2::varchar[])`,
      [id, Object.values(AuditAction)],
    );
    if (!row) throw new AppException('RESOURCE_NOT_FOUND');
    const event = summary(row);
    const changes =
      event.group === 'management'
        ? PUBLIC_FIELDS.filter(
            (field) => row.before[field] !== row.after[field],
          ).map((field) => ({
            field,
            before: row.before[field],
            after: row.after[field],
          }))
        : [];
    return {
      ...event,
      requestId: row.requestId,
      reason: row.reason,
      affectedIds: row.affectedIds,
      changes,
    };
  }
}
