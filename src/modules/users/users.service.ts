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
import {
  AppException,
  type FieldError,
} from '../../common/http/app-exception.js';
import type { RequestMeta } from '../../common/http/request-meta.js';
import {
  likePattern,
  offsetOf,
  pageResult,
} from '../../common/pagination/pagination.js';
import { normalizeEmail } from '../../common/text/normalize.js';
import { RecordStatus, Role } from '../../database/entities/enums.js';
import { User } from '../../database/entities/user.entity.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { checkPasswordStrength } from '../auth/password-policy.js';
import { PasswordService } from '../auth/password.service.js';
import { SessionService } from '../auth/session.service.js';
import type {
  BulkStatusResultDto,
  BulkUserStatusDto,
  ChangeUserRoleDto,
  ChangeUserStatusDto,
  CreateUserDto,
  RestoreUserDto,
  UpdateUserDto,
  UserResponseDto,
  UsersQueryDto,
} from './dto/users.dto.js';
import {
  canCreate,
  canManage,
  isAllowedRoleTransition,
  visibleRoles,
} from './user-policy.js';

export function toUserResponse(
  user: User,
  hasPassword: boolean,
): UserResponseDto {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    hasPassword,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
    lastActiveAt: user.lastActiveAt,
    archivedAt: user.archivedAt,
  };
}

const SORT_COLUMNS = {
  createdAt: 'user.createdAt',
  updatedAt: 'user.updatedAt',
  fullName: 'user.fullName',
  email: 'user.email',
  role: 'user.role',
  status: 'user.status',
  lastLoginAt: 'user.lastLoginAt',
} as const;

type UserPatch = Partial<
  Pick<
    User,
    'role' | 'status' | 'archivedAt' | 'passwordHash' | 'mustChangePassword'
  >
>;

const userNotFound = () => new AppException('USER_NOT_FOUND');
const snapshot = (user: User) => ({
  fullName: user.fullName,
  email: user.email,
  role: user.role,
  status: user.status,
});
const isAdministrative = (role: Role): boolean => role !== Role.LEARNER;

@Injectable()
export class UsersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  // ---------------------------------------------------------------- reads

  /** Entity + `has_password` (credential readiness) without ever loading the hash. */
  private select(
    manager: EntityManager | Repository<User> = this.users,
  ): SelectQueryBuilder<User> {
    const builder =
      manager instanceof EntityManager
        ? manager.createQueryBuilder(User, 'user')
        : manager.createQueryBuilder('user');
    return builder.addSelect('(user.passwordHash IS NOT NULL)', 'has_password');
  }

  private async readOne(
    builder: SelectQueryBuilder<User>,
  ): Promise<UserResponseDto | null> {
    const { entities, raw } = await builder.getRawAndEntities<{
      has_password: boolean;
    }>();
    const user = entities[0];
    return user ? toUserResponse(user, Boolean(raw[0]?.has_password)) : null;
  }

  private async view(
    manager: EntityManager,
    id: string,
  ): Promise<UserResponseDto> {
    const found = await this.readOne(
      this.select(manager).where('user.id = :id', { id }),
    );
    if (!found) throw userNotFound();
    return found;
  }

  async list(actor: Principal, query: UsersQueryDto) {
    const roles = visibleRoles(actor.role).filter(
      (role) =>
        !query.accountType ||
        (query.accountType === 'user') === (role === Role.LEARNER),
    );
    const sorting = { sortBy: query.sortBy, sortOrder: query.sortOrder };
    const filters = {
      accountType: query.accountType,
      search: query.search,
      status: query.status,
      role: query.role,
    };
    if (!roles.length || (query.role && !roles.includes(query.role)))
      return pageResult([], 0, query, sorting, filters);
    const builder = this.select().where('user.role IN (:...roles)', {
      roles: query.role ? [query.role] : roles,
    });
    // Archived users stay out of ordinary lists unless explicitly requested.
    if (query.status)
      builder.andWhere('user.status = :status', { status: query.status });
    else
      builder.andWhere('user.status <> :archived', {
        archived: RecordStatus.ARCHIVED,
      });
    if (query.search)
      builder.andWhere(
        '(user.fullName ILIKE :search OR user.email ILIKE :search)',
        {
          search: likePattern(query.search),
        },
      );
    const total = await builder.clone().getCount();
    const { entities, raw } = await builder
      .orderBy(SORT_COLUMNS[query.sortBy], query.sortOrder, 'NULLS LAST')
      .addOrderBy('user.id', 'ASC')
      .offset(offsetOf(query))
      .limit(query.limit)
      .getRawAndEntities<{ has_password: boolean }>();
    const items = entities.map((user, index) =>
      toUserResponse(user, Boolean(raw[index]?.has_password)),
    );
    return pageResult(items, total, query, sorting, filters);
  }

  async get(actor: Principal, id: string): Promise<UserResponseDto> {
    const found = await this.readOne(
      this.select().where('user.id = :id', { id }),
    );
    // Hidden roles look identical to missing records (no administrator enumeration).
    if (!found || !visibleRoles(actor.role).includes(found.role))
      throw userNotFound();
    return found;
  }

  // ---------------------------------------------------------------- writes

  async create(
    actor: Principal,
    input: CreateUserDto,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    const role = input.role ?? Role.LEARNER;
    if (!canCreate(actor.role, role))
      throw new AppException('ROLE_ASSIGNMENT_FORBIDDEN');
    const email = normalizeEmail(input.email);
    const passwordHash = await this.initialPasswordHash(
      role,
      input.initialPassword,
      {
        email,
        fullName: input.fullName,
      },
    );
    await this.assertEmailAvailable(this.dataSource.manager, email);
    return this.dataSource.transaction(async (manager) => {
      const id = randomUUID();
      await manager.insert(User, {
        id,
        fullName: input.fullName,
        email,
        normalizedEmail: email,
        passwordHash,
        role,
        status: input.status ?? RecordStatus.ACTIVE,
        // Administrator credentials are always provisional.
        mustChangePassword: passwordHash !== null,
        authVersion: 0,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      const created = await this.view(manager, id);
      await this.audit.record(
        {
          actorId: actor.id,
          actorName: actor.fullName,
          targetName: created.fullName,
          action: AuditAction.USER_CREATED,
          targetType: 'USER',
          targetId: id,
          meta,
          after: {
            fullName: created.fullName,
            email: created.email,
            role,
            status: created.status,
          },
        },
        manager,
      );
      return created;
    });
  }

  async update(
    actor: Principal,
    id: string,
    input: UpdateUserDto,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const [target] = await this.lockUsers(manager, [id]);
      if (!target || !canManage(actor.role, target.role)) throw userNotFound();
      if (target.status === RecordStatus.ARCHIVED)
        throw new AppException('USER_ARCHIVED');
      const before = snapshot(target);
      const patch: Partial<
        Pick<User, 'fullName' | 'email' | 'normalizedEmail'>
      > = {};
      if (input.fullName !== undefined && input.fullName !== target.fullName)
        patch.fullName = input.fullName;
      if (input.email !== undefined) {
        const email = normalizeEmail(input.email);
        if (email !== target.normalizedEmail) {
          await this.assertEmailAvailable(manager, email, id);
          patch.email = email;
          patch.normalizedEmail = email;
        }
      }
      if (Object.keys(patch).length > 0) {
        await manager.update(User, { id }, { ...patch, updatedBy: actor.id });
        await this.audit.record(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            targetName: patch.fullName ?? target.fullName,
            action: AuditAction.USER_UPDATED,
            targetType: 'USER',
            targetId: id,
            meta,
            before,
            after: { ...before, ...patch },
          },
          manager,
        );
      }
      return this.view(manager, id);
    });
  }

  async changeStatus(
    actor: Principal,
    id: string,
    input: ChangeUserStatusDto,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const superAdmins = await this.lockActiveSuperAdmins(manager);
      const [target] = await this.lockUsers(manager, [id]);
      this.assertStatusChangeAllowed(actor, target, input.status);
      if (target!.status === input.status)
        throw new AppException('USER_INVALID_STATUS');
      if (input.status === RecordStatus.INACTIVE)
        this.assertSuperAdminRemains(superAdmins, [target!]);
      await this.applyStatus(manager, actor, [target!], input.status);
      await this.audit.record(
        {
          actorId: actor.id,
          actorName: actor.fullName,
          targetName: target!.fullName,
          action: AuditAction.USER_STATUS_CHANGED,
          targetType: 'USER',
          targetId: id,
          meta,
          before: { status: target!.status },
          after: { status: input.status },
          metadata: { reason: input.reason ?? null },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }

  async changeRole(
    actor: Principal,
    id: string,
    input: ChangeUserRoleDto,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    if (input.role === Role.SUPER_ADMIN)
      throw new AppException('ROLE_ASSIGNMENT_FORBIDDEN');
    return this.dataSource.transaction(async (manager) => {
      await this.lockActiveSuperAdmins(manager);
      const [target] = await this.lockUsers(manager, [id]);
      if (!target || !canManage(actor.role, target.role)) throw userNotFound();
      if (target.id === actor.id)
        throw new AppException('ROLE_ASSIGNMENT_FORBIDDEN');
      if (target.role === Role.SUPER_ADMIN)
        throw new AppException('ADMIN_PROTECTED');
      if (target.status === RecordStatus.ARCHIVED)
        throw new AppException('USER_ARCHIVED');
      if (target.role === input.role)
        throw new AppException('USER_ROLE_CONFLICT');
      if (!isAllowedRoleTransition(target.role, input.role))
        throw new AppException('ROLE_ASSIGNMENT_FORBIDDEN');
      const set: UserPatch = { role: input.role };
      if (input.role === Role.ADMIN) {
        const hasPassword = await this.hasPassword(manager, id);
        if (hasPassword && input.initialPassword !== undefined)
          throw this.invalidInitialPassword(
            'NOT_ALLOWED',
            'Tài khoản đã có mật khẩu; không thể đặt lại qua thao tác đổi vai trò.',
          );
        if (!hasPassword) {
          set.passwordHash = await this.initialPasswordHash(
            Role.ADMIN,
            input.initialPassword,
            {
              email: target.email,
              fullName: target.fullName,
            },
          );
        }
        set.mustChangePassword = true;
      } else {
        // Demotion drops the administrator credential: re-promotion needs a fresh one.
        set.passwordHash = null;
        set.mustChangePassword = false;
      }
      if (input.role !== Role.ADMIN && input.initialPassword !== undefined) {
        throw this.invalidInitialPassword(
          'NOT_ALLOWED',
          'Không cần mật khẩu khi chuyển về Learner.',
        );
      }
      await this.applyUpdate(manager, actor, [id], set, true);
      await this.audit.record(
        {
          actorId: actor.id,
          actorName: actor.fullName,
          targetName: target.fullName,
          action: AuditAction.USER_ROLE_CHANGED,
          targetType: 'USER',
          targetId: id,
          meta,
          before: { role: target.role },
          after: { role: input.role },
          metadata: { reason: input.reason ?? null },
        },
        manager,
      );
      return this.view(manager, id);
    });
  }

  async archive(
    actor: Principal,
    id: string,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const superAdmins = await this.lockActiveSuperAdmins(manager);
      const [target] = await this.lockUsers(manager, [id]);
      if (!target || !canManage(actor.role, target.role)) throw userNotFound();
      if (target.id === actor.id) throw new AppException('ADMIN_PROTECTED');
      if (target.status === RecordStatus.ARCHIVED)
        throw new AppException('USER_ARCHIVED');
      this.assertSuperAdminRemains(superAdmins, [target]);
      await this.applyUpdate(
        manager,
        actor,
        [id],
        { status: RecordStatus.ARCHIVED, archivedAt: new Date() },
        true,
      );
      await this.audit.record(
        {
          actorId: actor.id,
          actorName: actor.fullName,
          targetName: target.fullName,
          action: AuditAction.USER_ARCHIVED,
          targetType: 'USER',
          targetId: id,
          meta,
          before: { status: target.status },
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
    input: RestoreUserDto,
    meta: RequestMeta,
  ): Promise<UserResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const [target] = await this.lockUsers(manager, [id]);
      if (!target || !canManage(actor.role, target.role)) throw userNotFound();
      if (target.status !== RecordStatus.ARCHIVED)
        throw new AppException('USER_INVALID_STATUS');
      const administrative = isAdministrative(target.role);
      // Restoring never bypasses security: administrators come back inactive by default
      // and must choose a new password before they can use the system again.
      const status =
        input.status ??
        (administrative ? RecordStatus.INACTIVE : RecordStatus.ACTIVE);
      await this.applyUpdate(
        manager,
        actor,
        [id],
        {
          status,
          archivedAt: null,
          ...(administrative ? { mustChangePassword: true } : {}),
        },
        administrative,
      );
      await this.audit.record(
        {
          actorId: actor.id,
          actorName: actor.fullName,
          targetName: target.fullName,
          action: AuditAction.USER_RESTORED,
          targetType: 'USER',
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

  /** All-or-nothing: any ineligible target aborts the whole batch. */
  async bulkStatus(
    actor: Principal,
    input: BulkUserStatusDto,
    meta: RequestMeta,
  ): Promise<BulkStatusResultDto> {
    return this.dataSource.transaction(async (manager) => {
      const superAdmins = await this.lockActiveSuperAdmins(manager);
      const targets = await this.lockUsers(manager, input.userIds);
      // Hidden (unmanageable) ids are reported exactly like missing ones.
      const found = new Set(
        targets
          .filter((target) => canManage(actor.role, target.role))
          .map((target) => target.id),
      );
      const errors: FieldError[] = input.userIds.flatMap((userId, index) =>
        found.has(userId)
          ? []
          : [
              {
                field: `userIds[${index}]`,
                code: 'USER_NOT_FOUND',
                message: 'Không tìm thấy người dùng.',
              },
            ],
      );
      if (errors.length > 0)
        throw new AppException('USER_NOT_FOUND', { errors });
      for (const target of targets)
        this.assertStatusChangeAllowed(actor, target, input.status);
      const changing = targets.filter(
        (target) => target.status !== input.status,
      );
      if (input.status === RecordStatus.INACTIVE)
        this.assertSuperAdminRemains(superAdmins, changing);
      if (!changing.length) return { affectedCount: 0, updatedIds: [] };
      const previousStatus = changing[0]!.status;
      await this.applyStatus(manager, actor, changing, input.status);
      const updatedIds = changing.map((target) => target.id).sort();
      await this.audit.record(
        {
          actorId: actor.id,
          action: AuditAction.USER_STATUS_CHANGED,
          targetType: 'USER',
          targetId: null,
          actorName: actor.fullName,
          meta,
          before: { status: previousStatus },
          after: { status: input.status },
          metadata: { updatedIds, reason: input.reason ?? null, bulk: true },
        },
        manager,
      );
      return { affectedCount: updatedIds.length, updatedIds };
    });
  }

  // ---------------------------------------------------------------- helpers

  private invalidInitialPassword(code: string, message: string): AppException {
    return new AppException('VALIDATION_FAILED', {
      errors: [{ field: 'initialPassword', code, message }],
    });
  }

  /** Learner → null (passwordless). Admin → validated, hashed, never the bootstrap default. */
  private async initialPasswordHash(
    role: Role,
    password: string | undefined,
    personal: { email: string; fullName: string },
  ): Promise<string | null> {
    if (!isAdministrative(role)) {
      if (password !== undefined)
        throw this.invalidInitialPassword(
          'NOT_ALLOWED_FOR_ROLE',
          'Tài khoản Learner không có mật khẩu đăng nhập trong Phase 1.',
        );
      return null;
    }
    if (password === undefined || password === '')
      throw this.invalidInitialPassword(
        'REQUIRED_FIELD',
        'Mật khẩu khởi tạo là bắt buộc khi tạo tài khoản quản trị.',
      );
    if (checkPasswordStrength(password, personal))
      throw new AppException('PASSWORD_TOO_WEAK', {
        errors: [
          {
            field: 'initialPassword',
            code: 'PASSWORD_TOO_WEAK',
            message:
              'Mật khẩu khởi tạo chưa đủ mạnh. Vui lòng dùng tối thiểu 12 ký tự và tránh mật khẩu phổ biến.',
          },
        ],
      });
    return this.passwords.hash(password);
  }

  private async assertEmailAvailable(
    manager: EntityManager,
    normalizedEmail: string,
    exceptId?: string,
  ): Promise<void> {
    const query = manager
      .createQueryBuilder(User, 'user')
      .where('user.normalizedEmail = :email', { email: normalizedEmail });
    if (exceptId) query.andWhere('user.id <> :exceptId', { exceptId });
    if (await query.getExists())
      throw new AppException('USER_EMAIL_ALREADY_EXISTS', {
        errors: [
          {
            field: 'email',
            code: 'DUPLICATE_EMAIL',
            message: 'Email này đã được sử dụng.',
          },
        ],
      });
  }

  private async hasPassword(
    manager: EntityManager,
    id: string,
  ): Promise<boolean> {
    const rows: Array<{ has: boolean }> = await manager.query(
      'SELECT (password_hash IS NOT NULL) AS has FROM users WHERE id = $1',
      [id],
    );
    return Boolean(rows[0]?.has);
  }

  /**
   * Serializes privileged mutations: every status/role/archive operation first locks the
   * active SUPER_ADMIN set in id order, so two concurrent demotions cannot both pass the
   * "last SUPER_ADMIN" check.
   */
  private async lockActiveSuperAdmins(
    manager: EntityManager,
  ): Promise<string[]> {
    const rows: Array<{ id: string }> = await manager.query(
      `SELECT id FROM users WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE' ORDER BY id FOR NO KEY UPDATE`,
    );
    return rows.map((row) => row.id);
  }

  /**
   * FOR NO KEY UPDATE (not FOR UPDATE): token refresh inserts auth_sessions rows, whose FK needs
   * FOR KEY SHARE on the user; the weaker lock avoids a refresh-vs-mutation deadlock.
   */
  private async lockUsers(
    manager: EntityManager,
    ids: string[],
  ): Promise<User[]> {
    await manager.query(
      'SELECT id FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE',
      [ids],
    );
    return manager
      .getRepository(User)
      .find({ where: { id: In(ids) }, order: { id: 'ASC' } });
  }

  private assertSuperAdminRemains(
    activeSuperAdminIds: string[],
    leaving: User[],
  ): void {
    const leavingIds = new Set(
      leaving
        .filter(
          (user) =>
            user.role === Role.SUPER_ADMIN &&
            user.status === RecordStatus.ACTIVE,
        )
        .map((user) => user.id),
    );
    if (
      leavingIds.size > 0 &&
      activeSuperAdminIds.filter((id) => !leavingIds.has(id)).length === 0
    )
      throw new AppException('LAST_SUPER_ADMIN_PROTECTED');
  }

  private assertStatusChangeAllowed(
    actor: Principal,
    target: User | undefined,
    status: RecordStatus,
  ): void {
    if (!target || !canManage(actor.role, target.role)) throw userNotFound();
    if (target.id === actor.id) throw new AppException('ADMIN_PROTECTED');
    if (target.status === RecordStatus.ARCHIVED)
      throw new AppException('USER_ARCHIVED');
    if (status === RecordStatus.ARCHIVED)
      throw new AppException('USER_INVALID_STATUS');
  }

  private applyStatus(
    manager: EntityManager,
    actor: Principal,
    targets: User[],
    status: RecordStatus,
  ): Promise<void> {
    return this.applyUpdate(
      manager,
      actor,
      targets.map((target) => target.id),
      { status },
      // Deactivation must cut live access; reactivation does not need a version bump.
      status !== RecordStatus.ACTIVE,
    );
  }

  /** Single place that writes security-relevant user changes and invalidates sessions. */
  private async applyUpdate(
    manager: EntityManager,
    actor: Principal,
    ids: string[],
    set: UserPatch,
    invalidateSessions: boolean,
  ): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(User)
      .set({
        ...set,
        updatedBy: actor.id,
        ...(invalidateSessions
          ? { authVersion: () => 'auth_version + 1' }
          : {}),
      })
      .where('id IN (:...ids)', { ids })
      .execute();
    if (invalidateSessions)
      for (const id of ids) await this.sessions.revokeAllForUser(manager, id);
  }
}
