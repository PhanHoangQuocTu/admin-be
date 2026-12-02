import { createHash } from 'node:crypto';
import { AppException } from '../../common/http/app-exception.js';
import { ImportFileType } from '../../database/entities/enums.js';
import {
  CsvFormatError,
  parseCsv,
  type CsvLimits,
  type CsvRow,
} from './csv-parser.js';
import { WorkbookFormatError, readWorkbook } from './workbook.js';
import { ZipGuardError, hasZipMagic, inspectZip } from './zip-guard.js';

export interface StagedRowInput {
  rowNumber: number;
  /** Header → plain text value. */
  values: Record<string, string>;
}

export interface ParsedFile {
  fileType: ImportFileType;
  sheetName: string | null;
  headers: string[];
  rows: StagedRowInput[];
  fileHash: string;
}

export const MAX_COLUMNS = 50;
export const MAX_CELL_LENGTH = 10_000;
export const MAX_FILE_NAME_LENGTH = 255;

/** OLE2 header of legacy .xls (and other Office 97 formats): explicitly unsupported. */
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

const invalidType = (): AppException =>
  new AppException('IMPORT_INVALID_FILE_TYPE');

export function safeFileName(original: string): string {
  // multer exposes the raw header bytes as latin1; browsers send UTF-8.
  const decoded = Buffer.from(original, 'latin1').toString('utf8');
  const text = decoded.includes('�') ? original : decoded;
  const base = text.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (cleaned || 'upload').slice(-MAX_FILE_NAME_LENGTH);
}

/**
 * Decides the real file type from CONTENT, not from the client's extension or MIME type,
 * and requires them to agree (a renamed .zip/.exe/.xls is rejected).
 */
export function detectFileType(
  buffer: Buffer,
  fileName: string,
  mimeType: string | undefined,
): ImportFileType {
  const extension = fileName.toLowerCase().split('.').pop();
  if (buffer.subarray(0, OLE_MAGIC.length).equals(OLE_MAGIC))
    throw invalidType();
  if (extension === 'xlsx') {
    if (!hasZipMagic(buffer)) throw invalidType();
    return ImportFileType.XLSX;
  }
  if (extension === 'csv') {
    // A CSV that starts like a ZIP/PE/ELF/PDF binary is not text.
    const head = buffer.subarray(0, 4);
    if (
      hasZipMagic(buffer) ||
      head.subarray(0, 2).toString('latin1') === 'MZ' ||
      head.toString('latin1') === '%PDF' ||
      head.toString('latin1') === '\x7fELF'
    )
      throw invalidType();
    if (
      mimeType &&
      /^(application\/(zip|x-msdownload|pdf|octet-stream-exe))$/i.test(mimeType)
    )
      throw invalidType();
    return ImportFileType.CSV;
  }
  throw invalidType();
}

function toStaged(
  rows: CsvRow[],
  expectedMaxRows: number,
): { headers: string[]; staged: StagedRowInput[] } {
  const [headerRow, ...dataRows] = rows;
  if (!headerRow) throw new AppException('IMPORT_EMPTY_FILE');
  // Blank header cells are ignored; duplicate header names are disambiguated deterministically.
  const seen = new Map<string, number>();
  const columns = headerRow.cells.map((raw, index) => {
    const base = raw.normalize('NFC').trim();
    if (base === '') return { index, header: '' };
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { index, header: count === 1 ? base : `${base} (${count})` };
  });
  const headers = columns
    .filter((column) => column.header !== '')
    .map((column) => column.header);
  if (headers.length === 0)
    throw new AppException('IMPORT_REQUIRED_COLUMN_MISSING');
  if (dataRows.length === 0) throw new AppException('IMPORT_EMPTY_FILE');
  if (dataRows.length > expectedMaxRows)
    throw new AppException('IMPORT_ROW_LIMIT_EXCEEDED');
  const staged = dataRows.map((row) => ({
    rowNumber: row.rowNumber,
    values: Object.fromEntries(
      columns
        .filter((column) => column.header !== '')
        .map((column) => [
          column.header,
          (row.cells[column.index] ?? '').normalize('NFC').trim(),
        ]),
    ),
  }));
  return { headers, staged };
}

/** Parses an upload into staged rows; every failure maps to a catalog error code. */
export async function parseUpload(
  buffer: Buffer,
  fileName: string,
  mimeType: string | undefined,
  options: { maxRows: number; sheet?: string },
): Promise<ParsedFile> {
  if (buffer.length === 0) throw new AppException('IMPORT_EMPTY_FILE');
  const fileType = detectFileType(buffer, fileName, mimeType);
  const limits: CsvLimits = {
    maxRows: options.maxRows,
    maxColumns: MAX_COLUMNS,
    maxCellLength: MAX_CELL_LENGTH,
  };
  const fileHash = createHash('sha256').update(buffer).digest('hex');
  try {
    if (fileType === ImportFileType.CSV) {
      const { headers, staged } = toStaged(
        parseCsv(buffer, limits),
        options.maxRows,
      );
      return { fileType, sheetName: null, headers, rows: staged, fileHash };
    }
    inspectZip(buffer);
    const workbook = await readWorkbook(buffer, limits, options.sheet);
    const { headers, staged } = toStaged(workbook.rows, options.maxRows);
    return {
      fileType,
      sheetName: workbook.sheetName,
      headers,
      rows: staged,
      fileHash,
    };
  } catch (error) {
    if (error instanceof AppException) throw error;
    if (error instanceof CsvFormatError) {
      if (error.reason === 'TOO_MANY_ROWS')
        throw new AppException('IMPORT_ROW_LIMIT_EXCEEDED');
      if (error.reason === 'EMPTY') throw new AppException('IMPORT_EMPTY_FILE');
      throw new AppException('IMPORT_FILE_CORRUPTED');
    }
    if (error instanceof WorkbookFormatError) {
      if (error.reason === 'TOO_MANY_ROWS')
        throw new AppException('IMPORT_ROW_LIMIT_EXCEEDED');
      if (error.reason === 'EMPTY') throw new AppException('IMPORT_EMPTY_FILE');
      throw new AppException('IMPORT_FILE_CORRUPTED');
    }
    if (error instanceof ZipGuardError)
      throw new AppException('IMPORT_FILE_CORRUPTED');
    // Anything else from a third-party parser is treated as a corrupted upload,
    // never leaking parser internals.
    throw new AppException('IMPORT_FILE_CORRUPTED');
  }
}
