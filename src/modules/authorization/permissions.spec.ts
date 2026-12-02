import { Role } from '../../database/entities/enums.js';
import {
  hasPermission,
  isAdminRole,
  Permission,
  permissionsFor,
} from './permissions.js';

/** Permission matrix from spec §8.3 (Yes/No per role). */
const MATRIX: Array<[string, string[], boolean, boolean, boolean]> = [
  ['Dashboard Read', [Permission.DASHBOARD_READ], true, true, false],
  ['Learner Read', [Permission.USERS_READ], true, true, false],
  ['Learner Create', [Permission.USERS_CREATE], true, true, false],
  ['Learner Update', [Permission.USERS_UPDATE], true, true, false],
  ['Learner Archive', [Permission.USERS_ARCHIVE], true, true, false],
  ['Admin Read', [Permission.ADMINS_READ], true, false, false],
  ['Admin Create', [Permission.ADMINS_CREATE], true, false, false],
  [
    'Admin Role Assignment',
    [Permission.ADMINS_ASSIGN_ROLE],
    true,
    false,
    false,
  ],
  ['Vocabulary Read', [Permission.VOCABULARY_READ], true, true, false],
  ['Vocabulary Create', [Permission.VOCABULARY_CREATE], true, true, false],
  ['Vocabulary Update', [Permission.VOCABULARY_UPDATE], true, true, false],
  ['Vocabulary Archive', [Permission.VOCABULARY_ARCHIVE], true, true, false],
  [
    'Category Management',
    [Permission.CATEGORIES_MANAGE, Permission.CATEGORIES_READ],
    true,
    true,
    false,
  ],
  ['Vocabulary Import', [Permission.IMPORTS_CREATE], true, true, false],
  ['Import History', [Permission.IMPORTS_READ], true, true, false],
];

describe('RBAC permission matrix (spec §8.3)', () => {
  it.each(MATRIX)('%s', (_name, permissions, superAdmin, admin, learner) => {
    for (const permission of permissions as Array<
      (typeof Permission)[keyof typeof Permission]
    >) {
      expect(hasPermission(Role.SUPER_ADMIN, permission)).toBe(superAdmin);
      expect(hasPermission(Role.ADMIN, permission)).toBe(admin);
      expect(hasPermission(Role.LEARNER, permission)).toBe(learner);
    }
  });

  it('gives SUPER_ADMIN every permission and LEARNER none', () => {
    expect(permissionsFor(Role.SUPER_ADMIN).sort()).toEqual(
      Object.values(Permission).sort(),
    );
    expect(permissionsFor(Role.LEARNER)).toEqual([]);
  });

  it('never gives ADMIN the administrator-management permissions', () => {
    const admin = permissionsFor(Role.ADMIN);
    expect(admin).not.toContain(Permission.ADMINS_READ);
    expect(admin).not.toContain(Permission.ADMINS_CREATE);
    expect(admin).not.toContain(Permission.ADMINS_ASSIGN_ROLE);
    expect(admin).toContain(Permission.DASHBOARD_READ);
  });

  it('returns a defensive copy so callers cannot mutate the policy', () => {
    const copy = permissionsFor(Role.ADMIN);
    copy.length = 0;
    expect(permissionsFor(Role.ADMIN).length).toBeGreaterThan(0);
  });

  it('identifies administrative roles', () => {
    expect(isAdminRole(Role.SUPER_ADMIN)).toBe(true);
    expect(isAdminRole(Role.ADMIN)).toBe(true);
    expect(isAdminRole(Role.LEARNER)).toBe(false);
  });
});
