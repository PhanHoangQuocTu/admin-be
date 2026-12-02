import {
  collapseWhitespace,
  hasControlCharacters,
  normalizeEmail,
  normalizeExampleEn,
  normalizeExampleVi,
  normalizeMeaning,
  normalizeName,
  normalizeWord,
  slugify,
} from './normalize.js';

describe('text normalization (single shared policy)', () => {
  it('normalizes emails case-insensitively and trims', () => {
    expect(normalizeEmail('  Tu.Phan@Example.COM ')).toBe(
      'tu.phan@example.com',
    );
  });

  it('treats book/BOOK/Book and padded/multi-space variants as the same headword', () => {
    const forms = ['book', 'BOOK', 'Book', '  book ', 'bOoK'];
    expect(new Set(forms.map(normalizeWord)).size).toBe(1);
    expect(normalizeWord('take   care\tof')).toBe('take care of');
    expect(normalizeWord('Take Care Of')).toBe('take care of');
  });

  it('keeps hyphens, apostrophes and multiword expressions intact', () => {
    expect(normalizeWord("Mother-in-law's")).toBe("mother-in-law's");
    expect(normalizeWord('make a decision')).toBe('make a decision');
  });

  it('applies Unicode NFC so composed/decomposed Vietnamese are equal, never stripping accents', () => {
    const composed = 'Quyển sách'.normalize('NFC');
    const decomposed = 'Quyển sách'.normalize('NFD');
    expect(composed).not.toBe(decomposed);
    expect(normalizeMeaning(decomposed)).toBe(normalizeMeaning(composed));
    expect(normalizeMeaning('  ĐẶT   CHỖ ')).toBe('đặt chỗ');
    expect(normalizeMeaning('đẹp')).not.toBe(normalizeMeaning('dep'));
  });

  it('normalizes examples for comparison while the display text keeps punctuation', () => {
    expect(normalizeExampleEn('  I read   a Book every day. ')).toBe(
      'i read a book every day.',
    );
    expect(normalizeExampleVi('Tôi đọc  MỘT quyển sách.')).toBe(
      'tôi đọc một quyển sách.',
    );
    expect(normalizeExampleEn('Hello.')).not.toBe(normalizeExampleEn('Hello'));
  });

  it('normalizes category names', () => {
    expect(normalizeName('  Food  &  DRINK ')).toBe('food & drink');
  });

  describe('slugify', () => {
    it.each([
      ['Food & Drink', 'food-drink'],
      ['Work & Business', 'work-business'],
      ['  Travel   &   Transportation  ', 'travel-transportation'],
      ['Sức khỏe & Đời sống', 'suc-khoe-doi-song'],
      ['--Hello__World!!', 'hello-world'],
      ['Tech/AI 2026', 'tech-ai-2026'],
    ])('%s → %s', (name, slug) => {
      expect(slugify(name)).toBe(slug);
    });

    it('returns an empty string when nothing safe remains (callers must reject it)', () => {
      expect(slugify('!!!')).toBe('');
      expect(slugify('   ')).toBe('');
    });

    it('caps the length at 120 characters', () => {
      expect(slugify('a'.repeat(300))).toHaveLength(120);
    });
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
