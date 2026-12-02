/** Bounded RFC 4180 CSV parser (BOM, quotes, escaped quotes, multiline cells, CRLF/LF). */

export class CsvFormatError extends Error {
  constructor(
    readonly reason:
      | 'INVALID_ENCODING'
      | 'NUL_BYTE'
      | 'UNTERMINATED_QUOTE'
      | 'TOO_MANY_ROWS'
      | 'TOO_MANY_COLUMNS'
      | 'CELL_TOO_LONG'
      | 'EMPTY',
  ) {
    super(reason);
  }
}

export interface CsvLimits {
  maxRows: number;
  maxColumns: number;
  maxCellLength: number;
}

export interface CsvRow {
  /** 1-based line number of the row's first line in the file (header = 1). */
  rowNumber: number;
  cells: string[];
}

const DELIMITERS = [',', ';', '\t'] as const;

/** Strict UTF-8 decode: invalid sequences and NUL bytes are rejected, BOM removed. */
export function decodeCsv(buffer: Buffer): string {
  if (buffer.includes(0)) throw new CsvFormatError('NUL_BYTE');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(
      buffer,
    );
  } catch {
    throw new CsvFormatError('INVALID_ENCODING');
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Consistent delimiter policy: pick from the header line (outside quotes); default comma. */
export function detectDelimiter(text: string): string {
  const headerEnd = (() => {
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (char === '"') quoted = !quoted;
      else if (!quoted && (char === '\n' || char === '\r')) return index;
    }
    return text.length;
  })();
  const header = text.slice(0, headerEnd);
  let best: string = ',';
  let bestCount = 0;
  for (const delimiter of DELIMITERS) {
    const count = header.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(buffer: Buffer, limits: CsvLimits): CsvRow[] {
  const text = decodeCsv(buffer);
  if (text.trim() === '') throw new CsvFormatError('EMPTY');
  const delimiter = detectDelimiter(text);
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let rowStartLine = 1;
  let wasQuoted = false;

  const pushCell = () => {
    if (cell.length > limits.maxCellLength)
      throw new CsvFormatError('CELL_TOO_LONG');
    cells.push(cell);
    if (cells.length > limits.maxColumns)
      throw new CsvFormatError('TOO_MANY_COLUMNS');
    cell = '';
    wasQuoted = false;
  };
  const pushRow = () => {
    const hadQuotedCell = wasQuoted;
    pushCell();
    // Fully blank lines are skipped; a row with only empty quoted cells is data.
    if (!(cells.length === 1 && cells[0] === '' && !hadQuotedCell))
      rows.push({ rowNumber: rowStartLine, cells });
    // header + max data rows
    if (rows.length > limits.maxRows + 1)
      throw new CsvFormatError('TOO_MANY_ROWS');
    cells = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else {
        if (char === '\n') line += 1;
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === '') {
      quoted = true;
      wasQuoted = true;
    } else if (char === delimiter) pushCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      pushRow();
      line += 1;
      rowStartLine = line;
    } else cell += char;
  }
  if (quoted) throw new CsvFormatError('UNTERMINATED_QUOTE');
  if (cell !== '' || cells.length > 0) pushRow();
  return rows;
}
