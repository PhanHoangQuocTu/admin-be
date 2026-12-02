import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { RuntimeConfig } from '../../config/runtime-config.js';
import { Role } from '../../database/entities/enums.js';
import { TokenService, hashRefreshToken } from './token.service.js';

const env = {
  JWT_ACCESS_SECRET: 'a'.repeat(48),
  JWT_ACCESS_TTL_SECONDS: 900,
  JWT_ISSUER: 'issuer-test',
  JWT_AUDIENCE: 'audience-test',
};
const jwt = new JwtService();
const tokens = new TokenService(jwt, { env } as unknown as RuntimeConfig);
const user = { id: randomUUID(), role: Role.ADMIN, authVersion: 3 };
const sid = randomUUID();

const sign = (payload: object, options: object = {}) =>
  jwt.signAsync(payload, {
    secret: env.JWT_ACCESS_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    ...options,
  });

describe('TokenService', () => {
  it('issues an access token with only the necessary claims (no PII, no secrets)', async () => {
    const { accessToken, expiresIn } = await tokens.issueAccessToken(user, sid);
    expect(expiresIn).toBe(900);
    const claims = jwt.decode<Record<string, unknown>>(accessToken);
    expect(Object.keys(claims).sort()).toEqual(
      [
        'aud',
        'authVersion',
        'exp',
        'iat',
        'iss',
        'jti',
        'role',
        'sid',
        'sub',
      ].sort(),
    );
    expect(claims).toMatchObject({
      sub: user.id,
      sid,
      role: 'ADMIN',
      authVersion: 3,
      iss: 'issuer-test',
      aud: 'audience-test',
    });
    expect((claims.exp as number) - (claims.iat as number)).toBe(900);
    expect(JSON.stringify(claims)).not.toMatch(/email|password|name/i);
  });

  it('round-trips valid claims', async () => {
    const { accessToken } = await tokens.issueAccessToken(user, sid);
    await expect(tokens.verifyAccessToken(accessToken)).resolves.toMatchObject({
      sub: user.id,
      sid,
      role: Role.ADMIN,
      authVersion: 3,
    });
  });

  it.each([
    [
      'wrong secret',
      () =>
        sign(
          {
            sub: user.id,
            sid,
            role: 'ADMIN',
            authVersion: 0,
            jti: randomUUID(),
          },
          { secret: 'b'.repeat(48) },
        ),
    ],
    [
      'wrong issuer',
      () =>
        sign(
          {
            sub: user.id,
            sid,
            role: 'ADMIN',
            authVersion: 0,
            jti: randomUUID(),
          },
          { issuer: 'other' },
        ),
    ],
    [
      'wrong audience',
      () =>
        sign(
          {
            sub: user.id,
            sid,
            role: 'ADMIN',
            authVersion: 0,
            jti: randomUUID(),
          },
          { audience: 'other' },
        ),
    ],
    [
      'non-uuid subject',
      () =>
        sign({
          sub: 'nope',
          sid,
          role: 'ADMIN',
          authVersion: 0,
          jti: randomUUID(),
        }),
    ],
    [
      'unknown role',
      () =>
        sign({
          sub: user.id,
          sid,
          role: 'ROOT',
          authVersion: 0,
          jti: randomUUID(),
        }),
    ],
    [
      'missing authVersion',
      () => sign({ sub: user.id, sid, role: 'ADMIN', jti: randomUUID() }),
    ],
    [
      'HS512 instead of HS256',
      () =>
        sign(
          {
            sub: user.id,
            sid,
            role: 'ADMIN',
            authVersion: 0,
            jti: randomUUID(),
          },
          { algorithm: 'HS512' },
        ),
    ],
  ])('rejects %s with AUTH_INVALID_TOKEN', async (_name, make) => {
    await expect(tokens.verifyAccessToken(await make())).rejects.toMatchObject({
      code: 'AUTH_INVALID_TOKEN',
    });
  });

  it('rejects an unsigned alg=none token', async () => {
    const part = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const forged = `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub: user.id, sid, role: 'SUPER_ADMIN', authVersion: 0, jti: 'x' })}.`;
    await expect(tokens.verifyAccessToken(forged)).rejects.toMatchObject({
      code: 'AUTH_INVALID_TOKEN',
    });
  });

  it('distinguishes expiry from invalidity', async () => {
    const expired = await sign(
      { sub: user.id, sid, role: 'ADMIN', authVersion: 0, jti: randomUUID() },
      { expiresIn: -5 },
    );
    await expect(tokens.verifyAccessToken(expired)).rejects.toMatchObject({
      code: 'AUTH_TOKEN_EXPIRED',
    });
  });

  it('generates unique 256-bit opaque refresh tokens and hashes them with sha256', () => {
    const first = tokens.generateRefreshToken();
    const second = tokens.generateRefreshToken();
    expect(first.token).not.toBe(second.token);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hash).toBe(hashRefreshToken(first.token));
    expect(first.hash).not.toContain(first.token);
  });
});
