import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../../common/http/app-exception.js';
import { AuthService } from '../auth/auth.service.js';
import {
  ALLOW_PENDING_PASSWORD_CHANGE,
  PUBLIC_ROUTE,
  REQUIRED_PERMISSIONS,
} from './auth.decorators.js';
import type { AuthenticatedRequest } from './auth.decorators.js';
import { hasPermission, type PermissionKey } from './permissions.js';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match =
      typeof header === 'string' ? /^Bearer ([^\s]+)$/i.exec(header) : null;
    if (!match?.[1] || match[1].length > 4096)
      throw new AppException('AUTH_UNAUTHORIZED');
    // Principal is rebuilt from current database state on every request, so role,
    // status and password-change changes apply immediately (no stale privileges).
    request.user = await this.auth.authenticate(match[1]);
    return true;
  }
}

/** Fail-closed authorization: every non-public route must declare a policy. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;
    const required = this.reflector.getAllAndOverride<
      PermissionKey[] | undefined
    >(REQUIRED_PERMISSIONS, targets);
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new AppException('AUTH_UNAUTHORIZED');
    if (required === undefined) throw new AppException('ACCESS_FORBIDDEN');
    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(
        ALLOW_PENDING_PASSWORD_CHANGE,
        targets,
      )
    )
      throw new AppException('PASSWORD_CHANGE_REQUIRED');
    if (!required.every((permission) => hasPermission(user.role, permission)))
      throw new AppException('ACCESS_FORBIDDEN');
    return true;
  }
}
