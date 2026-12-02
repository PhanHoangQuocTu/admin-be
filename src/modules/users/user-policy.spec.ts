import { Role } from '../../database/entities/enums.js';
import {
  canCreate,
  canManage,
  canView,
  creatableRoles,
  isAllowedRoleTransition,
  visibleRoles,
} from './user-policy.js';

describe('user administration policy', () => {
  it('limits what each actor can see', () => {
    expect(visibleRoles(Role.SUPER_ADMIN)).toEqual([
      Role.SUPER_ADMIN,
      Role.ADMIN,
      Role.LEARNER,
    ]);
    expect(visibleRoles(Role.ADMIN)).toEqual([Role.LEARNER]);
    expect(visibleRoles(Role.LEARNER)).toEqual([]);
    expect(canView(Role.ADMIN, Role.SUPER_ADMIN)).toBe(false);
    expect(canView(Role.ADMIN, Role.ADMIN)).toBe(false);
  });

  it('never allows creating SUPER_ADMIN through the ordinary API', () => {
    expect(creatableRoles(Role.SUPER_ADMIN)).toEqual([
      Role.LEARNER,
      Role.ADMIN,
    ]);
    expect(creatableRoles(Role.ADMIN)).toEqual([Role.LEARNER]);
    expect(canCreate(Role.SUPER_ADMIN, Role.SUPER_ADMIN)).toBe(false);
    expect(canCreate(Role.ADMIN, Role.ADMIN)).toBe(false);
    expect(canCreate(Role.LEARNER, Role.LEARNER)).toBe(false);
  });

  it('lets ADMIN manage learners only and SUPER_ADMIN manage everyone', () => {
    expect(canManage(Role.ADMIN, Role.LEARNER)).toBe(true);
    expect(canManage(Role.ADMIN, Role.ADMIN)).toBe(false);
    expect(canManage(Role.ADMIN, Role.SUPER_ADMIN)).toBe(false);
    expect(canManage(Role.SUPER_ADMIN, Role.ADMIN)).toBe(true);
  });

  it('permits only LEARNER ↔ ADMIN role transitions', () => {
    expect(isAllowedRoleTransition(Role.LEARNER, Role.ADMIN)).toBe(true);
    expect(isAllowedRoleTransition(Role.ADMIN, Role.LEARNER)).toBe(true);
    expect(isAllowedRoleTransition(Role.LEARNER, Role.SUPER_ADMIN)).toBe(false);
    expect(isAllowedRoleTransition(Role.ADMIN, Role.SUPER_ADMIN)).toBe(false);
    expect(isAllowedRoleTransition(Role.SUPER_ADMIN, Role.ADMIN)).toBe(false);
    expect(isAllowedRoleTransition(Role.SUPER_ADMIN, Role.LEARNER)).toBe(false);
  });
});
