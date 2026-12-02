import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

/** Shared by the service and the seeder (which runs outside the Nest container). */
export const hashPassword = (password: string): Promise<string> =>
  hash(password, {
    type: argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

@Injectable()
export class PasswordService {
  /** Verified against when the account is unknown/credential-less, to equalize timing. */
  private readonly dummyHash = this.hash(randomBytes(32).toString('hex'));
  hash(password: string): Promise<string> {
    return hashPassword(password);
  }
  /** A missing or null hash is never a valid credential. */
  async matches(
    password: string,
    passwordHash?: string | null,
  ): Promise<boolean> {
    const stored = passwordHash ?? undefined;
    let valid = false;
    try {
      valid = await verify(stored ?? (await this.dummyHash), password);
    } catch {
      valid = false;
    }
    return stored !== undefined && valid;
  }
}
