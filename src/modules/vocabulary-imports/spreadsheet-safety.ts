/**
 * Spreadsheet/CSV formula-injection protection (OWASP "CSV injection", spec §21.9).
 * Applied to every user-controlled value written to a CSV template/report. XLSX cells are
 * written as literal strings (never as formulas), so they need no prefix.
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const neutralizeFormula = (value: string): string =>
  FORMULA_PREFIX.test(value) ? `'${value}` : value;

const NEEDS_QUOTES = /[",\r\n]/;

/** One RFC 4180 field: formula-neutralized, quoted when it holds a delimiter, quote or newline. */
export function csvField(
  value: string | number | boolean | null | undefined,
): string {
  const text = neutralizeFormula(
    value === null || value === undefined ? '' : String(value),
  );
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** UTF-8 BOM + CRLF rows: opens correctly in Excel with Vietnamese text. */
export function toCsv(
  rows: ReadonlyArray<
    ReadonlyArray<string | number | boolean | null | undefined>
  >,
): Buffer {
  const body = rows.map((row) => row.map(csvField).join(',')).join('\r\n');
  return Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(`${body}\r\n`, 'utf8'),
  ]);
}
