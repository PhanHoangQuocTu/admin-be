import { Role } from '../../database/entities/enums.js';

/** Centralized permission catalog and role policy (spec §8.3). Single source of truth. */
export const Permission = {
  DASHBOARD_READ: 'dashboard:read',
  AUDIT_READ: 'audit:read',
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_ARCHIVE: 'users:archive',
  ADMINS_READ: 'admins:read',
  ADMINS_CREATE: 'admins:create',
  ADMINS_ASSIGN_ROLE: 'admins:assign-role',
  ROLES_READ: 'roles:read',
} as const;

export type PermissionKey = (typeof Permission)[keyof typeof Permission];

const ALL_PERMISSIONS = Object.values(Permission);

const SUPER_ADMIN_ONLY: readonly PermissionKey[] = [
  Permission.AUDIT_READ,
  Permission.ADMINS_READ,
  Permission.ADMINS_CREATE,
  Permission.ADMINS_ASSIGN_ROLE,
];

const ROLE_PERMISSIONS: Record<Role, readonly PermissionKey[]> = {
  [Role.SUPER_ADMIN]: ALL_PERMISSIONS,
  [Role.ADMIN]: ALL_PERMISSIONS.filter(
    (permission) => !SUPER_ADMIN_ONLY.includes(permission),
  ),
  // LEARNER has no admin capability in Phase 1 and is never issued an admin session.
  [Role.LEARNER]: [],
};

export const ADMIN_ROLES: readonly Role[] = [Role.SUPER_ADMIN, Role.ADMIN];
export const isAdminRole = (role: Role): boolean => ADMIN_ROLES.includes(role);

export const permissionsFor = (role: Role): PermissionKey[] => [
  ...ROLE_PERMISSIONS[role],
];

export const hasPermission = (role: Role, permission: PermissionKey): boolean =>
  ROLE_PERMISSIONS[role].includes(permission);

export const accountManagementRoles = () =>
  Object.values(Role).map((role) => ({
    role,
    permissions: permissionsFor(role),
  }));
