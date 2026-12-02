import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/http/app-exception.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import { normalizeEmail } from '../../common/text/normalize.js';
import { AuthSession } from '../../database/entities/auth-session.entity.js';
import { RecordStatus } from '../../database/entities/enums.js';
import { User } from '../../database/entities/user.entity.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { isAdminRole, permissionsFor } from '../authorization/permissions.js';
import type {
  AuthUserDto,
  ChangePasswordDto,
  LoginDto,
  LoginResponseDto,
  MeResponseDto,
} from './dto/auth.dto.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { checkPasswordStrength } from './password-policy.js';
import { PasswordService } from './password.service.js';
import { SessionService, type IssuedSession } from './session.service.js';
import { TokenService, hashRefreshToken } from './token.service.js';

/** What the controller needs: the JSON body plus the refresh token to put in the cookie. */
export interface AuthResult<T> {
  body: T;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const ACTIVITY_TOUCH_INTERVAL_MINUTES = 5;

type RefreshFailure =
  | 'AUTH_INVALID_TOKEN'
  | 'AUTH_SESSION_REVOKED'
  | 'AUTH_REFRESH_TOKEN_REUSED'
  | 'AUTH_TOKEN_EXPIRED';
type RefreshOutcome =
  | { ok: false; error: RefreshFailure }
  | { ok: true; user: User; next: IssuedSession };

export function toAuthUser(user: User): AuthUserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottleService,
    private readonly audit: AuditService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async login(
    input: LoginDto,
    meta: RequestMeta,
  ): Promise<AuthResult<LoginResponseDto>> {
    const email = normalizeEmail(input.email);
    const ip = meta.ipAddress ?? 'unknown';
    // Counted atomically before verification so parallel guesses cannot dodge the limits.
    const reservation = await this.throttle.reserve(email, ip);
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.normalizedEmail = :email', { email })
      .getOne();
    // Always run a hash verification (dummy hash when unknown) to equalize timing.
    const passwordValid = await this.passwords.matches(
      input.password,
      user?.passwordHash,
    );
    // Unknown email, wrong password, null hash and non-admin roles are indistinguishable.
    if (!user || !passwordValid || !isAdminRole(user.role)) {
      await this.audit.record({
        actorId: user && passwordValid ? user.id : null,
        action: AuditAction.LOGIN_FAILURE,
        targetType: 'USER',
        targetId: user?.id ?? null,
        meta,
        metadata: { reason: 'INVALID_CREDENTIALS' },
      });
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    }
    // Only after the password is proven do status errors become visible (no enumeration).
    if (user.status !== RecordStatus.ACTIVE) {
      // The credential was right, so this was not a guess.
      await this.throttle.release(reservation);
      await this.audit.record({
        actorId: user.id,
        action: AuditAction.LOGIN_FAILURE,
        targetType: 'USER',
        targetId: user.id,
        meta,
        metadata: { reason: `ACCOUNT_${user.status}` },
      });
      throw new AppException(
        user.status === RecordStatus.ARCHIVED
          ? 'ACCOUNT_ARCHIVED'
          : 'ACCOUNT_INACTIVE',
      );
    }
    const issued = await this.dataSource.transaction(async (manager) => {
      const session = await this.sessions.create(manager, user.id, meta);
      await manager.update(User, { id: user.id }, { lastLoginAt: new Date() });
      await this.audit.record(
        {
          actorId: user.id,
          action: AuditAction.LOGIN_SUCCESS,
          targetType: 'USER',
          targetId: user.id,
          meta,
        },
        manager,
      );
      return session;
    });
    await this.throttle.recordSuccess(email, ip);
    const access = await this.tokens.issueAccessToken(user, issued.familyId);
    return {
      refreshToken: issued.refreshToken,
      refreshExpiresAt: issued.expiresAt,
      body: {
        accessToken: access.accessToken,
        tokenType: 'Bearer',
        expiresIn: access.expiresIn,
        requiresPasswordChange: user.mustChangePassword,
        user: toAuthUser(user),
        permissions: permissionsFor(user.role),
      },
    };
  }

  /**
   * Rotates the refresh token. Policy: a token that was already rotated and is presented
   * again is treated as theft (or an uncoordinated parallel refresh) and the whole family
   * is revoked; the caller must log in again. There is no grace window.
   */
  async refresh(
    rawToken: string | undefined,
    meta: RequestMeta,
  ): Promise<AuthResult<LoginResponseDto>> {
    if (!rawToken) throw new AppException('AUTH_UNAUTHORIZED');
    const hash = hashRefreshToken(rawToken);
    // Failures are returned (not thrown) so replay revocation commits before the 401.
    const outcome = await this.dataSource.transaction(
      async (manager): Promise<RefreshOutcome> => {
        const session = await manager
          .getRepository(AuthSession)
          .createQueryBuilder('session')
          .setLock('pessimistic_write')
          .where('session.tokenHash = :hash', { hash })
          .getOne();
        if (!session) return { ok: false, error: 'AUTH_INVALID_TOKEN' };
        if (session.revokedAt) {
          if (session.replacedBySessionId) {
            await this.sessions.revokeFamily(manager, session.familyId);
            await this.audit.record(
              {
                actorId: session.userId,
                action: AuditAction.REFRESH_REUSE_DETECTED,
                targetType: 'USER',
                targetId: session.userId,
                meta,
              },
              manager,
            );
            return { ok: false, error: 'AUTH_REFRESH_TOKEN_REUSED' };
          }
          return { ok: false, error: 'AUTH_SESSION_REVOKED' };
        }
        if (session.expiresAt.getTime() <= Date.now())
          return { ok: false, error: 'AUTH_TOKEN_EXPIRED' };
        const user = await manager.getRepository(User).findOneBy({
          id: session.userId,
        });
        if (
          !user ||
          user.status !== RecordStatus.ACTIVE ||
          !isAdminRole(user.role)
        ) {
          await this.sessions.revokeFamily(manager, session.familyId);
          return { ok: false, error: 'AUTH_SESSION_REVOKED' };
        }
        const next = await this.sessions.create(
          manager,
          user.id,
          meta,
          session.familyId,
        );
        await manager.update(
          AuthSession,
          { id: session.id },
          {
            revokedAt: new Date(),
            replacedBySessionId: next.sessionId,
            lastUsedAt: new Date(),
          },
        );
        return { ok: true, user, next };
      },
    );
    if (!outcome.ok) throw new AppException(outcome.error);
    const access = await this.tokens.issueAccessToken(
      outcome.user,
      outcome.next.familyId,
    );
    return {
      refreshToken: outcome.next.refreshToken,
      refreshExpiresAt: outcome.next.expiresAt,
      body: {
        accessToken: access.accessToken,
        tokenType: 'Bearer',
        expiresIn: access.expiresIn,
        requiresPasswordChange: outcome.user.mustChangePassword,
        user: toAuthUser(outcome.user),
        permissions: permissionsFor(outcome.user.role),
      },
    };
  }

  /** Idempotent: unknown/expired/already-revoked tokens succeed silently. */
  async logout(rawToken: string | undefined, meta: RequestMeta): Promise<void> {
    if (!rawToken) return;
    const session = await this.dataSource
      .getRepository(AuthSession)
      .findOneBy({ tokenHash: hashRefreshToken(rawToken) });
    if (!session) return;
    await this.dataSource.transaction(async (manager) => {
      await this.sessions.revokeFamily(manager, session.familyId);
      await this.audit.record(
        {
          actorId: session.userId,
          action: AuditAction.LOGOUT,
          targetType: 'USER',
          targetId: session.userId,
          meta,
        },
        manager,
      );
    });
  }

  async logoutAll(principal: Principal, meta: RequestMeta): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.increment(User, { id: principal.id }, 'authVersion', 1);
      await this.sessions.revokeAllForUser(manager, principal.id);
      await this.audit.record(
        {
          actorId: principal.id,
          action: AuditAction.LOGOUT_ALL,
          targetType: 'USER',
          targetId: principal.id,
          meta,
        },
        manager,
      );
    });
  }

  async me(principal: Principal): Promise<MeResponseDto> {
    const user = await this.users.findOneByOrFail({ id: principal.id });
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      permissions: permissionsFor(user.role),
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }

  async changePassword(
    principal: Principal,
    input: ChangePasswordDto,
    meta: RequestMeta,
  ): Promise<void> {
    if (input.newPassword !== input.confirmPassword)
      throw new AppException('PASSWORD_CONFIRMATION_MISMATCH', {
        errors: [
          {
            field: 'confirmPassword',
            code: 'PASSWORD_CONFIRMATION_MISMATCH',
            message: 'Mật khẩu xác nhận không khớp với mật khẩu mới.',
          },
        ],
      });
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: principal.id })
      .getOneOrFail();
    // Guessing the current password with a stolen access token is throttled like a login.
    const reservation = await this.throttle.reserve(
      `pwd:${user.id}`,
      meta.ipAddress ?? 'unknown',
    );
    if (
      !(await this.passwords.matches(input.currentPassword, user.passwordHash))
    )
      throw new AppException('PASSWORD_INCORRECT', {
        errors: [
          {
            field: 'currentPassword',
            code: 'PASSWORD_INCORRECT',
            message: 'Mật khẩu hiện tại không chính xác.',
          },
        ],
      });
    await this.throttle.release(reservation);
    if (input.newPassword === input.currentPassword)
      throw new AppException('PASSWORD_TOO_WEAK', {
        message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
        errors: [
          {
            field: 'newPassword',
            code: 'PASSWORD_UNCHANGED',
            message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
          },
        ],
      });
    const problem = checkPasswordStrength(input.newPassword, {
      email: user.email,
      fullName: user.fullName,
    });
    if (problem)
      throw new AppException('PASSWORD_TOO_WEAK', {
        errors: [
          {
            field: 'newPassword',
            code: `PASSWORD_${problem}`,
            message:
              'Mật khẩu mới chưa đủ mạnh. Vui lòng dùng tối thiểu 12 ký tự và tránh mật khẩu phổ biến.',
          },
        ],
      });
    const newHash = await this.passwords.hash(input.newPassword);
    await this.dataSource.transaction(async (manager) => {
      // Locks the row so two concurrent changes cannot both pass the verification above.
      // NO KEY UPDATE: does not conflict with the FK KEY SHARE taken by token refresh.
      await manager.query(
        'SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE',
        [user.id],
      );
      await manager
        .createQueryBuilder()
        .update(User)
        .set({
          passwordHash: newHash,
          mustChangePassword: false,
          authVersion: () => 'auth_version + 1',
          updatedBy: user.id,
        })
        .where('id = :id', { id: user.id })
        .execute();
      await this.sessions.revokeAllForUser(manager, user.id);
      await this.audit.record(
        {
          actorId: user.id,
          action: AuditAction.PASSWORD_CHANGED,
          targetType: 'USER',
          targetId: user.id,
          meta,
        },
        manager,
      );
    });
  }

  /** Builds the request principal from live database state; any mismatch is a 401. */
  async authenticate(accessToken: string): Promise<Principal> {
    const claims = await this.tokens.verifyAccessToken(accessToken);
    const user = await this.users.findOneBy({ id: claims.sub });
    if (
      !user ||
      user.authVersion !== claims.authVersion ||
      user.role !== claims.role ||
      !isAdminRole(user.role)
    )
      throw new AppException('AUTH_SESSION_REVOKED');
    if (user.status !== RecordStatus.ACTIVE)
      throw new AppException(
        user.status === RecordStatus.ARCHIVED
          ? 'ACCOUNT_ARCHIVED'
          : 'ACCOUNT_INACTIVE',
      );
    if (
      !(await this.sessions.isFamilyActive(
        this.dataSource.manager,
        claims.sid,
        user.id,
      ))
    )
      throw new AppException('AUTH_SESSION_REVOKED');
    await this.touchActivity(user.id);
    return {
      id: user.id,
      sessionId: claims.sid,
      role: user.role,
      fullName: user.fullName,
      email: user.email,
      mustChangePassword: user.mustChangePassword,
    };
  }

  /** Bounded write: at most one lastActiveAt update per user per interval. */
  private async touchActivity(userId: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE users SET last_active_at = now()
       WHERE id = $1 AND (last_active_at IS NULL
         OR last_active_at < now() - make_interval(mins => $2))`,
      [userId, ACTIVITY_TOUCH_INTERVAL_MINUTES],
    );
  }
}
