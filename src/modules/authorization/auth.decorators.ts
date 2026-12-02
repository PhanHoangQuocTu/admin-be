import {
  createParamDecorator,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '../../database/entities/enums.js';
import type { PermissionKey } from './permissions.js';

export const PUBLIC_ROUTE = 'auth:public';
export const REQUIRED_PERMISSIONS = 'auth:permissions';
export const ALLOW_PENDING_PASSWORD_CHANGE =
  'auth:allow-pending-password-change';

/** Route needs no authentication (login, refresh, logout, health). */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

/**
 * Declares the permissions an authenticated actor must hold. Routes with neither
 * `@Public()` nor `@RequirePermissions()` are denied (fail-closed, see PermissionsGuard).
 * An empty list means "any authenticated admin".
 */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Whitelists a route during forced first-login password change (me, change-password). */
export const AllowPendingPasswordChange = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE, true);

export interface Principal {
  id: string;
  /** Refresh-session family the access token belongs to. */
  sessionId: string;
  role: Role;
  fullName: string;
  email: string;
  mustChangePassword: boolean;
}
export type AuthenticatedRequest = Request & { user?: Principal };
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
