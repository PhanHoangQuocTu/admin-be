import {
  collapseWhitespace,
  hasControlCharacters,
  normalizeEmail,
} from './normalize.js';

describe('text normalization (single shared policy)', () => {
  it('normalizes emails case-insensitively and trims', () => {
    expect(normalizeEmail('  Tu.Phan@Example.COM ')).toBe(
      'tu.phan@example.com',
    );
  });

  it('collapses whitespace only', () => {
    expect(collapseWhitespace(' a \n\t b  ')).toBe('a b');
  });

  it('detects control characters but allows tabs/newlines handling to callers', () => {
    expect(hasControlCharacters('abc\u0000')).toBe(true);
    expect(hasControlCharacters('abc\u007f')).toBe(true);
    expect(hasControlCharacters('/ˈrek.ərd/')).toBe(false);
    expect(hasControlCharacters('/rɪˈkɔːrd/ ˌ')).toBe(false);
  });
});
