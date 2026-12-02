/**
 * Single normalization policy shared by CRUD, search, import and duplicate detection
 * (spec §12.1). Display text is stored untouched; only the *_normalized columns use these.
 */

/** NFC + collapsed internal whitespace + trim. Diacritics are preserved. */
export const collapseWhitespace = (value: string): string =>
  value.normalize('NFC').replace(/\s+/gu, ' ').trim();

export const normalizeEmail = (email: string): string =>
  email.normalize('NFKC').trim().toLowerCase();

/** English headword: case-insensitive, whitespace-insensitive. */
export const normalizeWord = (word: string): string =>
  collapseWhitespace(word).toLocaleLowerCase('en-US');

/** Vietnamese meaning: case-folded with the vi locale; accents are never stripped. */
export const normalizeMeaning = (meaning: string): string =>
  collapseWhitespace(meaning).toLocaleLowerCase('vi-VN');

export const normalizeExampleEn = (text: string): string =>
  collapseWhitespace(text).toLocaleLowerCase('en-US');

export const normalizeExampleVi = (text: string): string =>
  collapseWhitespace(text).toLocaleLowerCase('vi-VN');

export const normalizeName = (name: string): string =>
  collapseWhitespace(name).toLocaleLowerCase('en-US');

/** URL-safe slug: strips accents (đ → d), lowercases, collapses separators to one hyphen. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
export const hasControlCharacters = (value: string): boolean =>
  CONTROL_CHARACTERS.test(value);
