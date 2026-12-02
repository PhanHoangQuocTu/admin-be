import {
  CsvFormatError,
  decodeCsv,
  detectDelimiter,
  parseCsv,
} from './csv-parser.js';
import { csvField, neutralizeFormula, toCsv } from './spreadsheet-safety.js';

const limits = { maxRows: 100, maxColumns: 20, maxCellLength: 1000 };
const parse = (text: string | Buffer) =>
  parseCsv(Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8'), limits);

describe('CSV parser', () => {
  it('parses plain rows and reports 1-based file line numbers (header = 1)', () => {
    const rows = parse('a,b\r\n1,2\n3,4');
    expect(rows).toEqual([
      { rowNumber: 1, cells: ['a', 'b'] },
      { rowNumber: 2, cells: ['1', '2'] },
      { rowNumber: 3, cells: ['3', '4'] },
    ]);
  });

  it('strips a UTF-8 BOM and keeps Vietnamese text intact', () => {
    const rows = parse(
      Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from('word,meaning_vi\nbook,quyển sách', 'utf8'),
      ]),
    );
    expect(rows[0]!.cells).toEqual(['word', 'meaning_vi']);
    expect(rows[1]!.cells).toEqual(['book', 'quyển sách']);
  });

  it('handles quoted commas, escaped quotes and multiline cells', () => {
    const rows = parse(
      'a,b,c\n"x, y","say ""hi""","line1\nline2"\nlast,row,here',
    );
    expect(rows[1]!.cells).toEqual(['x, y', 'say "hi"', 'line1\nline2']);
    // The row after a multiline cell reports its real line number.
    expect(rows[2]).toEqual({ rowNumber: 4, cells: ['last', 'row', 'here'] });
  });

  it('skips blank lines but keeps rows of empty quoted cells', () => {
    const rows = parse('a,b\n\n1,2\n\n\n');
    expect(rows.map((row) => row.cells)).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parse('a\n""\nx').map((row) => row.cells)).toEqual([
      ['a'],
      [''],
      ['x'],
    ]);
  });

  it('keeps empty cells and short rows positional', () => {
    expect(parse('a,b,c\n1,,3\n4').map((row) => row.cells)).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
      ['4'],
    ]);
  });

  it('detects semicolon and tab delimiters from the header', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(detectDelimiter('a,b;c,d\n')).toBe(',');
    expect(parse('word;meaning\nbook;sách').map((row) => row.cells)).toEqual([
      ['word', 'meaning'],
      ['book', 'sách'],
    ]);
    expect(detectDelimiter('"a;b",c\n')).toBe(',');
  });

  it.each([
    ['NUL byte', Buffer.from('a,b\n1,\u0000'), 'NUL_BYTE'],
    [
      'invalid UTF-8',
      Buffer.from([0x61, 0x2c, 0xff, 0xfe, 0x0a]),
      'INVALID_ENCODING',
    ],
    ['unterminated quote', Buffer.from('a,b\n"open,2'), 'UNTERMINATED_QUOTE'],
    ['empty file', Buffer.from('   \n'), 'EMPTY'],
    [
      'too many columns',
      Buffer.from(
        `${Array.from({ length: 21 }, (_, i) => `c${i}`).join(',')}\n`,
      ),
      'TOO_MANY_COLUMNS',
    ],
    ['oversized cell', Buffer.from(`a\n${'x'.repeat(1001)}`), 'CELL_TOO_LONG'],
    [
      'too many rows',
      Buffer.from(`a\n${Array.from({ length: 101 }, () => 'x').join('\n')}`),
      'TOO_MANY_ROWS',
    ],
  ])('rejects %s', (_name, buffer, reason) => {
    expect(() => parseCsv(buffer, limits)).toThrow(CsvFormatError);
    try {
      parseCsv(buffer, limits);
    } catch (error) {
      expect((error as CsvFormatError).reason).toBe(reason);
    }
  });

  it('allows exactly the maximum number of data rows', () => {
    expect(
      parse(`a\n${Array.from({ length: 100 }, () => 'x').join('\n')}`),
    ).toHaveLength(101);
  });

  it('exposes strict decoding on its own', () => {
    expect(decodeCsv(Buffer.from('ok'))).toBe('ok');
  });
});

describe('spreadsheet formula-injection protection', () => {
  it.each(['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tcmd', '\rcmd'])(
    'neutralizes %j with a leading apostrophe',
    (value) => {
      expect(neutralizeFormula(value)).toBe(`'${value}`);
    },
  );

  it.each(['normal', '/bʊk/', 'quyển sách', '1 + 1', 'a=b', ''])(
    'leaves %j untouched',
    (value) => {
      expect(neutralizeFormula(value)).toBe(value);
    },
  );

  it('quotes fields containing commas, quotes or newlines and neutralizes after escaping', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('l1\nl2')).toBe('"l1\nl2"');
    expect(csvField('=HYPERLINK("http://evil","x")')).toBe(
      `"'=HYPERLINK(""http://evil"",""x"")"`,
    );
    expect(csvField(null)).toBe('');
    expect(csvField(42)).toBe('42');
  });

  it('writes UTF-8 with BOM and CRLF rows, and round-trips through the parser', () => {
    const buffer = toCsv([
      ['word', 'meaning_vi'],
      ['book', 'quyển sách, "đặt chỗ"'],
      ['=evil', 'x'],
    ]);
    expect([...buffer.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(buffer.toString('utf8')).toContain('\r\n');
    const rows = parseCsv(buffer, limits);
    expect(rows[1]!.cells).toEqual(['book', 'quyển sách, "đặt chỗ"']);
    expect(rows[2]!.cells[0]).toBe("'=evil");
  });
});
