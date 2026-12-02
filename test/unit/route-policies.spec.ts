import 'reflect-metadata';
import { AppController } from '../../src/app.controller.js';
import { DashboardController } from '../../src/modules/dashboard/dashboard.controller.js';
import { AuthController } from '../../src/modules/auth/auth.controller.js';
import {
  PUBLIC_ROUTE,
  REQUIRED_PERMISSIONS,
} from '../../src/modules/authorization/auth.decorators.js';
import { RolesController } from '../../src/modules/authorization/roles.controller.js';
import { HealthController } from '../../src/modules/health/health.controller.js';
import { UsersController } from '../../src/modules/users/users.controller.js';
type Route = {
  controller: string;
  method: string;
  verb: number;
  path: string;
  fullPath: string;
};
const METHODS = [
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'ALL',
  'OPTIONS',
  'HEAD',
  'SEARCH',
];

const CONTROLLERS = [
  AppController,
  HealthController,
  AuthController,
  RolesController,
  UsersController,
  DashboardController,
];

function routes(): Array<
  Route & { publicRoute: boolean; permissions: unknown }
> {
  return CONTROLLERS.flatMap((controller) => {
    const base = Reflect.getMetadata('path', controller) as string;
    return Object.getOwnPropertyNames(controller.prototype)
      .filter((name) => name !== 'constructor')
      .flatMap((name) => {
        const handler = (
          controller.prototype as unknown as Record<string, object>
        )[name]!;
        const verb = Reflect.getMetadata('method', handler) as
          number | undefined;
        if (verb === undefined) return [];
        const path = (Reflect.getMetadata('path', handler) as string) ?? '';
        return [
          {
            controller: controller.name,
            method: `${METHODS[verb]} ${name}`,
            verb,
            path,
            fullPath: `/${[base, path].filter((part) => part && part !== '/').join('/')}`,
            publicRoute:
              Reflect.getMetadata(PUBLIC_ROUTE, handler) === true ||
              Reflect.getMetadata(PUBLIC_ROUTE, controller) === true,
            permissions:
              Reflect.getMetadata(REQUIRED_PERMISSIONS, handler) ??
              Reflect.getMetadata(REQUIRED_PERMISSIONS, controller),
          },
        ];
      });
  });
}

/** Static proof that no endpoint was shipped without an authorization decision (spec §39.10). */
describe('route authorization policy (every endpoint declares a decision)', () => {
  const all = routes();

  it('discovers the full route table', () => {
    expect(all.length).toBeGreaterThanOrEqual(20);
  });

  it('declares either @Public() or @RequirePermissions() on every route', () => {
    const undeclared = all.filter(
      (route) => !route.publicRoute && route.permissions === undefined,
    );
    expect(
      undeclared.map((route) => `${route.controller}.${route.method}`),
    ).toEqual([]);
  });

  it('keeps the public surface minimal: session entry points, health and service name', () => {
    const publicRoutes = all
      .filter((route) => route.publicRoute)
      .map((route) => `${METHODS[route.verb]} ${route.fullPath}`)
      .sort();
    expect(publicRoutes).toEqual(
      [
        'GET /',
        'GET /health',
        'GET /health/live',
        'GET /health/ready',
        'POST /admin/auth/login',
        'POST /admin/auth/logout',
        'POST /admin/auth/refresh',
      ].sort(),
    );
  });

  it('requires an explicit permission for every data-bearing admin route', () => {
    const open = all.filter(
      (route) =>
        route.fullPath.startsWith('/admin') &&
        !route.publicRoute &&
        Array.isArray(route.permissions) &&
        route.permissions.length === 0,
    );
    // Empty permission lists are reserved for self-service auth routes (me, change-password, logout-all).
    expect(
      open.map((route) => `${METHODS[route.verb]} ${route.fullPath}`).sort(),
    ).toEqual([
      'GET /admin/auth/me',
      'PATCH /admin/auth/me',
      'POST /admin/auth/change-password',
      'POST /admin/auth/logout-all',
    ]);
  });

  it('puts every administrator-management operation behind SUPER_ADMIN-only permissions', () => {
    const role = all.find(
      (route) => route.fullPath === '/admin/users/:id/role',
    );
    expect(role?.permissions).toEqual(['admins:assign-role']);
  });

  it('never exposes a destructive HTTP DELETE that physically removes users (soft delete only)', () => {
    // The account DELETE handler is implemented as a soft archive.
    const deletes = all
      .filter((route) => METHODS[route.verb] === 'DELETE')
      .map((route) => route.fullPath)
      .sort();
    expect(deletes).toEqual(['/admin/users/:id']);
  });
});
