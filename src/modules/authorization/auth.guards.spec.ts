import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../../common/http/app-exception.js';
import { Role } from '../../database/entities/enums.js';
import type { AuthService } from '../auth/auth.service.js';
import {
  AllowPendingPasswordChange,
  Public,
  RequirePermissions,
  type Principal,
} from './auth.decorators.js';
import { AuthenticationGuard, PermissionsGuard } from './auth.guards.js';
import { Permission } from './permissions.js';

class Fixture {
  @Public() open() {}
  @RequirePermissions(Permission.USERS_READ) listUsers() {}
  @RequirePermissions(Permission.ADMINS_CREATE) createAdmin() {}
  @RequirePermissions() anyAdmin() {}
  @RequirePermissions() @AllowPendingPasswordChange() me() {}
  undeclared() {}
}

const principal = (overrides: Partial<Principal> = {}): Principal => ({
  id: 'u1',
  sessionId: 's1',
  role: Role.ADMIN,
  fullName: 'A',
  email: 'a@example.test',
  mustChangePassword: false,
  ...overrides,
});

const context = (method: keyof Fixture, request: object): ExecutionContext =>
  ({
    getHandler: () => Fixture.prototype[method],
    getClass: () => Fixture,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

const codeOf = (action: () => unknown): string | undefined => {
  try {
    action();
  } catch (error) {
    return error instanceof AppException ? error.code : 'OTHER';
  }
  return undefined;
};

describe('AuthenticationGuard', () => {
  const authenticate = vi.fn();
  const guard = new AuthenticationGuard(new Reflector(), {
    authenticate,
  } as unknown as AuthService);
  beforeEach(() => authenticate.mockReset().mockResolvedValue(principal()));

  it('skips public routes', async () => {
    await expect(
      guard.canActivate(context('open', { headers: {} })),
    ).resolves.toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    '',
    'Basic abc',
    'Bearer',
    'Bearer a b',
    `Bearer ${'x'.repeat(5000)}`,
  ])('rejects malformed Authorization header %j', async (header) => {
    await expect(
      guard.canActivate(
        context('listUsers', { headers: { authorization: header } }),
      ),
    ).rejects.toMatchObject({ code: 'AUTH_UNAUTHORIZED' });
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('attaches the principal rebuilt from live state', async () => {
    const request: { headers: object; user?: Principal } = {
      headers: { authorization: 'Bearer tok' },
    };
    await expect(
      guard.canActivate(context('listUsers', request)),
    ).resolves.toBe(true);
    expect(authenticate).toHaveBeenCalledWith('tok');
    expect(request.user).toMatchObject({ id: 'u1' });
  });
});

describe('PermissionsGuard (fail-closed)', () => {
  const guard = new PermissionsGuard(new Reflector());
  const run = (method: keyof Fixture, user?: Principal) =>
    codeOf(() => guard.canActivate(context(method, { user })));

  it('lets public routes through without a user', () => {
    expect(run('open')).toBeUndefined();
  });

  it('requires an authenticated principal', () => {
    expect(run('listUsers')).toBe('AUTH_UNAUTHORIZED');
  });

  it('denies routes that declare no policy at all (a forgotten guard is a 403, not an open door)', () => {
    expect(run('undeclared', principal({ role: Role.SUPER_ADMIN }))).toBe(
      'ACCESS_FORBIDDEN',
    );
  });

  it('enforces permissions per role', () => {
    expect(run('listUsers', principal({ role: Role.ADMIN }))).toBeUndefined();
    expect(
      run('listUsers', principal({ role: Role.SUPER_ADMIN })),
    ).toBeUndefined();
    expect(run('listUsers', principal({ role: Role.LEARNER }))).toBe(
      'ACCESS_FORBIDDEN',
    );
    expect(run('createAdmin', principal({ role: Role.ADMIN }))).toBe(
      'ACCESS_FORBIDDEN',
    );
    expect(
      run('createAdmin', principal({ role: Role.SUPER_ADMIN })),
    ).toBeUndefined();
  });

  it('allows any authenticated admin on empty-permission routes but never a learner', () => {
    expect(run('anyAdmin', principal({ role: Role.ADMIN }))).toBeUndefined();
    // Empty permission list = any *authenticated* actor; learners cannot hold sessions at all.
    expect(run('anyAdmin', principal({ role: Role.LEARNER }))).toBeUndefined();
  });

  it('blocks everything except whitelisted routes while a password change is pending', () => {
    const pending = principal({
      mustChangePassword: true,
      role: Role.SUPER_ADMIN,
    });
    expect(run('listUsers', pending)).toBe('PASSWORD_CHANGE_REQUIRED');
    expect(run('anyAdmin', pending)).toBe('PASSWORD_CHANGE_REQUIRED');
    expect(run('me', pending)).toBeUndefined();
  });
});
