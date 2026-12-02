import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import type { RequestMeta } from '../../common/http/request-meta.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import { AuthSession } from '../../database/entities/auth-session.entity.js';
import { TokenService } from './token.service.js';

export interface IssuedSession {
  sessionId: string;
  familyId: string;
  refreshToken: string;
  expiresAt: Date;
}

/** Refresh-session persistence shared by auth and users (role/status changes revoke sessions). */
@Injectable()
export class SessionService {
  constructor(
    private readonly config: RuntimeConfig,
    private readonly tokens: TokenService,
  ) {}

  /** New session row; `familyId` is reused on rotation so a whole chain can be revoked. */
  async create(
    manager: EntityManager,
    userId: string,
    meta: RequestMeta,
    familyId?: string,
  ): Promise<IssuedSession> {
    const id = randomUUID();
    const family = familyId ?? id;
    const { token, hash } = this.tokens.generateRefreshToken();
    const expiresAt = new Date(
      Date.now() + this.config.env.JWT_REFRESH_TTL_SECONDS * 1000,
    );
    await manager.insert(AuthSession, {
      id,
      userId,
      tokenHash: hash,
      familyId: family,
      expiresAt,
      revokedAt: null,
      replacedBySessionId: null,
      lastUsedAt: null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { sessionId: id, familyId: family, refreshToken: token, expiresAt };
  }

  async revokeFamily(
    manager: EntityManager,
    familyId: string,
  ): Promise<boolean> {
    const result = await manager
      .createQueryBuilder()
      .update(AuthSession)
      .set({ revokedAt: () => 'now()' })
      .where('family_id = :familyId AND revoked_at IS NULL', { familyId })
      .execute();
    return Boolean(result.affected);
  }

  async revokeAllForUser(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(AuthSession)
      .set({ revokedAt: () => 'now()' })
      .where('user_id = :userId AND revoked_at IS NULL', { userId })
      .execute();
  }

  /** True while the family still has a live (unrevoked, unexpired) refresh session. */
  async isFamilyActive(
    manager: EntityManager,
    familyId: string,
    userId: string,
  ): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `SELECT 1 FROM auth_sessions
       WHERE family_id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > now()
       LIMIT 1`,
      [familyId, userId],
    );
    return rows.length > 0;
  }
}
