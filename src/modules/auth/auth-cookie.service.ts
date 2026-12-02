import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppException } from '../../common/http/app-exception.js';
import { RuntimeConfig } from '../../config/runtime-config.js';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * Refresh-token cookie handling and its CSRF defense:
 *  - HttpOnly (invisible to JS), Secure in production, SameSite from config (default strict);
 *  - Path restricted to the admin auth routes, so the cookie is not sent elsewhere;
 *  - cookie-authenticated endpoints reject any request whose Origin is not an allowed origin.
 */
@Injectable()
export class AuthCookieService {
  constructor(private readonly config: RuntimeConfig) {}

  private get path(): string {
    return `/${this.config.env.APP_API_PREFIX}/admin/auth`;
  }

  set(response: Response, token: string, expiresAt: Date): void {
    response.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: this.config.env.AUTH_COOKIE_SECURE,
      sameSite: this.config.env.AUTH_COOKIE_SAME_SITE,
      path: this.path,
      expires: expiresAt,
    });
  }

  clear(response: Response): void {
    response.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.config.env.AUTH_COOKIE_SECURE,
      sameSite: this.config.env.AUTH_COOKIE_SAME_SITE,
      path: this.path,
    });
  }

  /** Minimal Cookie header parser: only our own cookie is ever read. */
  read(request: Request): string | undefined {
    const header = request.headers.cookie;
    if (!header) return undefined;
    for (const part of header.split(';')) {
      const index = part.indexOf('=');
      if (index === -1) continue;
      if (part.slice(0, index).trim() !== REFRESH_COOKIE) continue;
      const value = part.slice(index + 1).trim();
      try {
        return decodeURIComponent(value) || undefined;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  /**
   * Browsers always send Origin on cross-site state-changing requests. A present Origin
   * must be allow-listed (or the API's own origin, e.g. Swagger UI); absent Origin means a
   * non-browser client, which has no ambient cookies to abuse.
   */
  assertTrustedOrigin(request: Request): void {
    const origin = request.headers.origin;
    if (!origin) return;
    const own = `${request.protocol}://${request.get('host')}`;
    if (origin === own || this.config.env.APP_CORS_ORIGINS.includes(origin))
      return;
    throw new AppException('ACCESS_FORBIDDEN');
  }
}
