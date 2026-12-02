import { Role } from '../../database/entities/enums.js';

/**
 * Pure role-based policy for administering users (spec §8.2, §8.5, §17).
 * Services additionally enforce lock-protected invariants (last SUPER_ADMIN, self-change).
 */

/** Roles whose records the actor may see at all. Hidden roles behave as "not found". */
export function visibleRoles(actor: Role): Role[] {
  if (actor === Role.SUPER_ADMIN)
    return [Role.SUPER_ADMIN, Role.ADMIN, Role.LEARNER];
  if (actor === Role.ADMIN) return [Role.LEARNER];
  return [];
}

export const canView = (actor: Role, target: Role): boolean =>
  visibleRoles(actor).includes(target);

/** Roles an actor may create through the ordinary create-user API (never SUPER_ADMIN). */
export function creatableRoles(actor: Role): Role[] {
  if (actor === Role.SUPER_ADMIN) return [Role.LEARNER, Role.ADMIN];
  if (actor === Role.ADMIN) return [Role.LEARNER];
  return [];
}

export const canCreate = (actor: Role, role: Role): boolean =>
  creatableRoles(actor).includes(role);

/** Update/status/archive/restore: ADMIN manages learners only; SUPER_ADMIN manages everyone. */
export const canManage = (actor: Role, target: Role): boolean =>
  canView(actor, target);

/** The only ordinary role transitions; SUPER_ADMIN is never granted or removed here. */
export const ROLE_TRANSITIONS: ReadonlyArray<readonly [Role, Role]> = [
  [Role.LEARNER, Role.ADMIN],
  [Role.ADMIN, Role.LEARNER],
];

export const isAllowedRoleTransition = (from: Role, to: Role): boolean =>
  ROLE_TRANSITIONS.some(([source, target]) => source === from && target === to);
