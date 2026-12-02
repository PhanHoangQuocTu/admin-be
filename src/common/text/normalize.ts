/**
 * Single normalization policy shared by account validation, search and duplicate detection
 *.
 */

/** NFC + collapsed internal whitespace + trim. Diacritics are preserved. */
export const collapseWhitespace = (value: string): string =>
  value.normalize('NFC').replace(/\s+/gu, ' ').trim();

export const normalizeEmail = (email: string): string =>
  email.normalize('NFKC').trim().toLowerCase();

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
export const hasControlCharacters = (value: string): boolean =>
  CONTROL_CHARACTERS.test(value);
