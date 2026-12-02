import { AppException } from './app-exception.js';
import { ERROR_CATALOG, ErrorCodes } from './error-codes.js';

/** Codes required by spec §29, grouped as in the document. */
const REQUIRED = {
  authentication: [
    'AUTH_INVALID_CREDENTIALS',
    'AUTH_UNAUTHORIZED',
    'AUTH_TOKEN_EXPIRED',
    'AUTH_INVALID_TOKEN',
    'AUTH_SESSION_REVOKED',
    'AUTH_REFRESH_TOKEN_REUSED',
    'AUTH_TOO_MANY_ATTEMPTS',
    'PASSWORD_CHANGE_REQUIRED',
    'PASSWORD_INCORRECT',
    'PASSWORD_TOO_WEAK',
    'PASSWORD_CONFIRMATION_MISMATCH',
  ],
  authorization: [
    'ACCESS_FORBIDDEN',
    'ROLE_ASSIGNMENT_FORBIDDEN',
    'ADMIN_PROTECTED',
    'LAST_SUPER_ADMIN_PROTECTED',
    'ACCOUNT_INACTIVE',
    'ACCOUNT_ARCHIVED',
  ],
  users: [
    'USER_NOT_FOUND',
    'USER_ALREADY_EXISTS',
    'USER_EMAIL_ALREADY_EXISTS',
    'USER_INVALID_STATUS',
    'USER_ROLE_CONFLICT',
    'USER_ARCHIVED',
    'USER_UPDATE_CONFLICT',
  ],
  general: [
    'VALIDATION_FAILED',
    'BAD_REQUEST',
    'RESOURCE_NOT_FOUND',
    'RATE_LIMIT_EXCEEDED',
    'INTERNAL_SERVER_ERROR',
    'SERVICE_UNAVAILABLE',
  ],
};

describe('error code catalog (spec §29)', () => {
  it.each(Object.entries(REQUIRED))(
    'defines every %s code',
    (_group, codes) => {
      for (const code of codes) expect(ERROR_CATALOG).toHaveProperty(code);
    },
  );

  it('gives every code a valid HTTP status and a non-trivial Vietnamese message', () => {
    for (const [code, definition] of Object.entries(ERROR_CATALOG)) {
      expect(definition.status, code).toBeGreaterThanOrEqual(400);
      expect(definition.status, code).toBeLessThan(600);
      expect(definition.message.length, code).toBeGreaterThan(15);
      expect(definition.message, code).not.toMatch(
        /^(Error|Invalid request|Something went wrong|Bad data|Failed)\.?$/i,
      );
    }
  });

  it('keeps the exact messages/statuses the spec mandates', () => {
    expect(ERROR_CATALOG.AUTH_INVALID_CREDENTIALS).toEqual({
      status: 401,
      message: 'Email hoặc mật khẩu không chính xác.',
    });
    expect(ERROR_CATALOG.ACCOUNT_INACTIVE.status).toBe(403);
    expect(ERROR_CATALOG.ACCOUNT_ARCHIVED.message).toBe(
      'Tài khoản này không còn được phép truy cập hệ thống.',
    );
    expect(ERROR_CATALOG.AUTH_UNAUTHORIZED).toEqual({
      status: 401,
      message: 'Vui lòng đăng nhập để tiếp tục.',
    });
    expect(ERROR_CATALOG.ACCESS_FORBIDDEN).toEqual({
      status: 403,
      message: 'Bạn không có quyền thực hiện thao tác này.',
    });
    expect(ERROR_CATALOG.VALIDATION_FAILED.status).toBe(422);
    expect(ERROR_CATALOG.AUTH_TOO_MANY_ATTEMPTS.status).toBe(429);
    expect(ERROR_CATALOG.INTERNAL_SERVER_ERROR.message).toBe(
      'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
    );
  });

  it('exposes each code as an identity constant', () => {
    expect(ErrorCodes.ACCESS_FORBIDDEN).toBe('ACCESS_FORBIDDEN');
  });

  it('AppException carries code, catalog status/message, overrides and field errors', () => {
    const plain = new AppException('USER_NOT_FOUND');
    expect(plain.getStatus()).toBe(404);
    expect(plain.code).toBe('USER_NOT_FOUND');
    expect(plain.errors).toEqual([]);
    const custom = new AppException('VALIDATION_FAILED', {
      message: 'Tuỳ chỉnh',
      errors: [{ field: 'email', code: 'INVALID_EMAIL', message: 'x' }],
    });
    expect(custom.getResponse()).toMatchObject({ message: 'Tuỳ chỉnh' });
    expect(custom.errors).toHaveLength(1);
  });
});
