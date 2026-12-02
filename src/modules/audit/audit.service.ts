import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { RequestMeta } from '../../common/http/request-meta.js';
import { AuditLog } from '../../database/entities/audit-log.entity.js';

export const AuditAction = {
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILURE: 'LOGIN_FAILURE',
  LOGOUT: 'LOGOUT',
  LOGOUT_ALL: 'LOGOUT_ALL',
  REFRESH_REUSE_DETECTED: 'REFRESH_REUSE_DETECTED',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  USER_STATUS_CHANGED: 'USER_STATUS_CHANGED',
  USER_ROLE_CHANGED: 'USER_ROLE_CHANGED',
  USER_ARCHIVED: 'USER_ARCHIVED',
  USER_RESTORED: 'USER_RESTORED',
  VOCABULARY_CREATED: 'VOCABULARY_CREATED',
  VOCABULARY_UPDATED: 'VOCABULARY_UPDATED',
  VOCABULARY_STATUS_CHANGED: 'VOCABULARY_STATUS_CHANGED',
  VOCABULARY_ARCHIVED: 'VOCABULARY_ARCHIVED',
  VOCABULARY_RESTORED: 'VOCABULARY_RESTORED',
  CATEGORY_CREATED: 'CATEGORY_CREATED',
  CATEGORY_UPDATED: 'CATEGORY_UPDATED',
  CATEGORY_STATUS_CHANGED: 'CATEGORY_STATUS_CHANGED',
  CATEGORY_ARCHIVED: 'CATEGORY_ARCHIVED',
  CATEGORY_RESTORED: 'CATEGORY_RESTORED',
  IMPORT_CONFIRMED: 'IMPORT_CONFIRMED',
  IMPORT_COMPLETED: 'IMPORT_COMPLETED',
  IMPORT_FAILED: 'IMPORT_FAILED',
} as const;
export type AuditActionKey = (typeof AuditAction)[keyof typeof AuditAction];

export interface AuditEntry {
  actorId: string | null;
  action: AuditActionKey;
  targetType: string;
  targetId?: string | null;
  meta: RequestMeta;
  metadata?: Record<string, unknown>;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

const SENSITIVE_KEY = /pass(word)?|token|hash|secret|cookie|authorization/i;

/** Audit rows must never carry credentials, whatever a caller passes in. */
export function sanitizeAudit(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeAudit);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SENSITIVE_KEY.test(key))
      .map(([key, item]) => [key, sanitizeAudit(item)]),
  );
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
  ) {}

  /**
   * Pass the transaction's EntityManager for business mutations so the audit row
   * commits (or rolls back) together with the change it describes.
   */
  async record(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const repository = manager ? manager.getRepository(AuditLog) : this.logs;
    await repository.insert({
      id: randomUUID(),
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      requestId: entry.meta.requestId,
      ipAddress: entry.meta.ipAddress,
      userAgent: entry.meta.userAgent,
      metadata: (sanitizeAudit(entry.metadata) as object | undefined) ?? null,
      beforeValue: (sanitizeAudit(entry.before) as object | undefined) ?? null,
      afterValue: (sanitizeAudit(entry.after) as object | undefined) ?? null,
    });
  }
}
