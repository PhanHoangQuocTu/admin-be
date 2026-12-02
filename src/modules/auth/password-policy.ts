import { DEFAULT_DEV_ADMIN_PASSWORD } from '../../config/env.schema.js';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Compact list of notoriously compromised choices; compared after stripping punctuation. */
const COMMON_PASSWORDS = new Set([
  'password1234',
  'password12345',
  'password123456',
  'passwordpassword',
  'administrator',
  'administrator1',
  'adminadmin123',
  'admin1234567',
  'admin12345678',
  'qwertyuiop12',
  'qwertyuiop123',
  'qwerty123456',
  'letmein12345',
  'letmein123456',
  'welcome12345',
  'welcome123456',
  '123456789012',
  '1234567890123',
  '111111111111',
  'iloveyou1234',
  'abcdefghijkl',
  'changeme1234',
  'changemenow1',
]);

export type PasswordProblem =
  'TOO_SHORT' | 'TOO_LONG' | 'COMMON' | 'LOW_VARIETY' | 'PERSONAL';

/**
 * Policy for administrator passwords: length first (passphrases welcome), no forced
 * composition rules, plus rejection of well-known weak choices and personal data.
 */
export function checkPasswordStrength(
  password: string,
  personal: { email?: string; fullName?: string } = {},
): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return 'TOO_SHORT';
  if (password.length > PASSWORD_MAX_LENGTH) return 'TOO_LONG';
  const squashed = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (
    COMMON_PASSWORDS.has(squashed) ||
    squashed === DEFAULT_DEV_ADMIN_PASSWORD.replace(/[^a-z0-9]/g, '')
  )
    return 'COMMON';
  if (new Set(password).size < 5) return 'LOW_VARIETY';
  const lowered = password.toLowerCase();
  const local = personal.email?.split('@')[0]?.toLowerCase();
  if (
    (personal.email && lowered === personal.email.toLowerCase()) ||
    (local && local.length >= 6 && lowered.includes(local)) ||
    (personal.fullName &&
      personal.fullName.trim().length >= 6 &&
      lowered === personal.fullName.trim().toLowerCase())
  )
    return 'PERSONAL';
  return null;
}
