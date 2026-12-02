import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/http/app-exception.js';
import { RuntimeConfig } from '../../config/runtime-config.js';
import { Role } from '../../database/entities/enums.js';

export interface AccessClaims {
  /** User id. */
  sub: string;
  /** Refresh-session family id. */
  sid: string;
  role: Role;
  authVersion: number;
  jti: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const hashRefreshToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: RuntimeConfig,
  ) {}

  async issueAccessToken(
    user: { id: string; role: Role; authVersion: number },
    sessionId: string,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const env = this.config.env;
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        sid: sessionId,
        role: user.role,
        authVersion: user.authVersion,
        jti: randomUUID(),
      },
      {
        algorithm: 'HS256',
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        secret: env.JWT_ACCESS_SECRET,
        expiresIn: env.JWT_ACCESS_TTL_SECONDS,
      },
    );
    return { accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS };
  }

  async verifyAccessToken(token: string): Promise<AccessClaims> {
    const env = this.config.env;
    let value: unknown;
    try {
      value = await this.jwt.verifyAsync<Record<string, unknown>>(token, {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        secret: env.JWT_ACCESS_SECRET,
      });
    } catch (error) {
      throw new AppException(
        error instanceof Error && error.name === 'TokenExpiredError'
          ? 'AUTH_TOKEN_EXPIRED'
          : 'AUTH_INVALID_TOKEN',
      );
    }
    if (
      typeof value !== 'object' ||
      value === null ||
      !('sub' in value) ||
      typeof value.sub !== 'string' ||
      !UUID.test(value.sub) ||
      !('sid' in value) ||
      typeof value.sid !== 'string' ||
      !UUID.test(value.sid) ||
      !('jti' in value) ||
      typeof value.jti !== 'string' ||
      !('role' in value) ||
      typeof value.role !== 'string' ||
      !Object.values(Role).includes(value.role as Role) ||
      !('authVersion' in value) ||
      typeof value.authVersion !== 'number'
    )
      throw new AppException('AUTH_INVALID_TOKEN');
    return {
      sub: value.sub,
      sid: value.sid,
      jti: value.jti,
      role: value.role as Role,
      authVersion: value.authVersion,
    };
  }

  /** Opaque 256-bit refresh token; only its sha256 is ever persisted. */
  generateRefreshToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: hashRefreshToken(token) };
  }
}
