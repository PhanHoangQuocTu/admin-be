import ExcelJS from 'exceljs';
import {
  PART_OF_SPEECH_LABELS,
  PartOfSpeech,
  CefrLevel,
} from '../../database/entities/enums.js';
import { IMPORT_COLUMNS } from './import-columns.js';
import type { CsvLimits, CsvRow } from './csv-parser.js';

export class WorkbookFormatError extends Error {
  constructor(
    readonly reason:
      | 'UNREADABLE'
      | 'NO_SHEET'
      | 'TOO_MANY_SHEETS'
      | 'TOO_MANY_ROWS'
      | 'TOO_MANY_COLUMNS'
      | 'TOO_MANY_CELLS'
      | 'CELL_TOO_LONG'
      | 'EMPTY',
  ) {
    super(reason);
  }
}

export const TEMPLATE_SHEETS = {
  instructions: 'Instructions',
  vocabulary: 'Vocabulary',
  allowedValues: 'Allowed Values',
} as const;

const MAX_SHEETS = 10;
const MAX_CELLS = 200_000;

/**
 * Plain text of a cell. Formula cells are NEVER evaluated: the cached result (or nothing)
 * is imported as literal text. Rich text, hyperlinks, dates, numbers and errors are
 * normalized explicitly so no object ever leaks into staging data.
 */
export function cellText(value: ExcelJS.CellValue | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint')
    return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if ('richText' in value)
      return value.richText.map((part) => part.text).join('');
    if ('formula' in value || 'sharedFormula' in value)
      return cellText((value as { result?: ExcelJS.CellValue }).result);
    if ('hyperlink' in value)
      return cellText((value as { text?: ExcelJS.CellValue }).text);
    if ('error' in value) return '';
  }
  return '';
}

/** Workbook-level ZIP checks are done by the caller; this enforces sheet/row/cell limits. */
export async function readWorkbook(
  buffer: Buffer,
  limits: CsvLimits,
  requestedSheet?: string,
): Promise<{ sheetName: string; rows: CsvRow[] }> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new WorkbookFormatError('UNREADABLE');
  }
  const sheets = workbook.worksheets;
  if (sheets.length === 0) throw new WorkbookFormatError('NO_SHEET');
  if (sheets.length > MAX_SHEETS)
    throw new WorkbookFormatError('TOO_MANY_SHEETS');
  const named = (name: string) =>
    sheets.find((sheet) => sheet.name.toLowerCase() === name.toLowerCase());
  const sheet =
    (requestedSheet ? named(requestedSheet) : undefined) ??
    (requestedSheet ? undefined : named(TEMPLATE_SHEETS.vocabulary)) ??
    (requestedSheet
      ? undefined
      : sheets.find(
          (candidate) =>
            candidate.state === 'visible' &&
            ![TEMPLATE_SHEETS.instructions, TEMPLATE_SHEETS.allowedValues]
              .map((name) => name.toLowerCase())
              .includes(candidate.name.toLowerCase()),
        ));
  if (!sheet) throw new WorkbookFormatError('NO_SHEET');
  if (sheet.rowCount > limits.maxRows + 1)
    throw new WorkbookFormatError('TOO_MANY_ROWS');
  if (sheet.columnCount > limits.maxColumns)
    throw new WorkbookFormatError('TOO_MANY_COLUMNS');
  if (sheet.rowCount * Math.max(sheet.columnCount, 1) > MAX_CELLS)
    throw new WorkbookFormatError('TOO_MANY_CELLS');

  const rows: CsvRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: string[] = [];
    for (let column = 1; column <= sheet.columnCount; column += 1) {
      const text = cellText(row.getCell(column).value);
      if (text.length > limits.maxCellLength)
        throw new WorkbookFormatError('CELL_TOO_LONG');
      cells.push(text);
    }
    if (cells.some((text) => text.trim() !== ''))
      rows.push({ rowNumber, cells });
  });
  if (rows.length === 0) throw new WorkbookFormatError('EMPTY');
  return { sheetName: sheet.name, rows };
}

// ------------------------------------------------------------------ writing

const HEADER_STYLE: Partial<ExcelJS.Style> = {
  font: { bold: true, color: { argb: 'FFFFFFFF' } },
  fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5597' } },
  alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
};

const toBuffer = async (workbook: ExcelJS.Workbook): Promise<Buffer> =>
  Buffer.from(await workbook.xlsx.writeBuffer());

const SAMPLE_ROWS: string[][] = [
  [
    'apple',
    '/ˈæp.əl/',
    '/ˈæp.əl/',
    'noun',
    'quả táo',
    'A1',
    'Food & Drink',
    '',
    'I eat an apple every morning.',
    'Tôi ăn một quả táo mỗi sáng.',
    'ACTIVE',
  ],
  [
    'book',
    '/bʊk/',
    '/bʊk/',
    'noun',
    'quyển sách',
    'A1',
    'Education',
    '',
    'I read a book every day.',
    'Tôi đọc một quyển sách mỗi ngày.',
    'ACTIVE',
  ],
  [
    'book',
    '/bʊk/',
    '/bʊk/',
    'noun',
    'quyển sách',
    'A1',
    'Education',
    '',
    'This book is interesting.',
    'Quyển sách này rất thú vị.',
    'ACTIVE',
  ],
  [
    'book',
    '/bʊk/',
    '/bʊk/',
    'verb',
    'đặt chỗ',
    'A2',
    'Travel & Transportation',
    '',
    'I booked a hotel yesterday.',
    'Tôi đã đặt khách sạn hôm qua.',
    'ACTIVE',
  ],
  [
    'beautiful',
    '/ˈbjuː.t̬ə.fəl/',
    '/ˈbjuː.tɪ.fəl/',
    'adjective',
    'đẹp',
    'A1',
    'Daily Life',
    '',
    'She has a beautiful smile.',
    'Cô ấy có nụ cười đẹp.',
    'ACTIVE',
  ],
];

export const SAMPLE_TEMPLATE_ROWS = SAMPLE_ROWS;

export const CEFR_VALUES = Object.values(CefrLevel);
export const POS_TEMPLATE_VALUES = Object.values(PartOfSpeech).map((value) =>
  value.toLowerCase(),
);

const INSTRUCTIONS: Array<[string, string?, string?]> = [
  ['HƯỚNG DẪN NHẬP TỪ VỰNG'],
  [
    'Mục đích: tệp mẫu này dùng để nhập hàng loạt từ vựng (Từ → Nghĩa → Ví dụ) vào hệ thống. Điền dữ liệu vào sheet "Vocabulary", lưu tệp và tải lên.',
  ],
  [''],
  ['CÁC CỘT', 'Bắt buộc?', 'Mô tả'],
  [
    'word',
    'Có',
    'Từ hoặc cụm từ tiếng Anh (ví dụ: book, take care of). Không phân biệt hoa/thường.',
  ],
  [
    'ipa_us',
    'Có',
    'Phiên âm IPA (Mỹ) của nghĩa này, ví dụ /bʊk/. Mỗi nghĩa có phiên âm riêng.',
  ],
  ['ipa_uk', 'Không', 'Phiên âm IPA (Anh), có thể để trống.'],
  [
    'part_of_speech',
    'Có',
    'Loại từ, chọn trong sheet "Allowed Values": noun, verb, adjective, adverb, pronoun, preposition, conjunction, interjection, determiner, auxiliary_verb, other.',
  ],
  ['meaning_vi', 'Có', 'Nghĩa tiếng Việt của từ ở loại từ này.'],
  [
    'cefr_level',
    'Không',
    'PRE_A1, A1, A2, B1, B2, C1, C2. Để trống nếu chưa gán trình độ (không tự đoán).',
  ],
  [
    'categories',
    'Không',
    'Một hoặc nhiều chủ đề đã có sẵn, ngăn cách bằng dấu | (ví dụ: Food & Drink | Daily Life). Hệ thống không tự tạo chủ đề mới.',
  ],
  ['usage_note', 'Không', 'Ghi chú cách dùng.'],
  ['example_en', 'Có', 'Một câu ví dụ tiếng Anh.'],
  ['example_vi', 'Có', 'Bản dịch tiếng Việt của câu ví dụ.'],
  [
    'status',
    'Không',
    'ACTIVE hoặc INACTIVE (mặc định ACTIVE). Chỉ áp dụng khi tạo từ mới.',
  ],
  [''],
  ['QUY TẮC NHIỀU NGHĨA / NHIỀU VÍ DỤ'],
  [
    'Mỗi dòng là MỘT câu ví dụ của MỘT nghĩa. Các dòng có cùng word + part_of_speech + meaning_vi được gộp thành một nghĩa; mỗi dòng thêm một ví dụ.',
  ],
  [
    'Cùng một word nhưng khác part_of_speech hoặc khác meaning_vi là các nghĩa khác nhau của cùng một từ (ví dụ book: noun "quyển sách" và verb "đặt chỗ").',
  ],
  [
    'Nếu cùng một nghĩa được ghi nhiều dòng, các giá trị ipa_us, cefr_level, usage_note không được mâu thuẫn; ô trống được bỏ qua và chủ đề của các dòng được gộp lại.',
  ],
  [''],
  ['TRÙNG LẶP'],
  [
    'Từ đã tồn tại: nghĩa/ví dụ mới được thêm vào từ hiện có, không tạo từ trùng. Nghĩa và ví dụ đã tồn tại sẽ bị bỏ qua. Từ đã lưu trữ cần được khôi phục trước.',
  ],
  [
    'Phiên âm hoặc CEFR khác với nghĩa đã tồn tại sẽ được báo xung đột và không bị ghi đè.',
  ],
  [''],
  ['LƯU Ý QUAN TRỌNG'],
  [
    'Giữ nguyên tên cột ở dòng đầu tiên. Không dùng công thức trong ô dữ liệu: công thức không được tính toán, chỉ giá trị chữ được nhập.',
  ],
  [
    'Giới hạn mặc định: 5 MB và 2.000 dòng dữ liệu mỗi tệp. Hệ thống chỉ ghi dữ liệu sau khi bạn xem trước và xác nhận.',
  ],
];

export async function buildTemplateWorkbook(
  categories: ReadonlyArray<{ name: string }>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'English Learning Platform';
  workbook.created = new Date();

  const instructions = workbook.addWorksheet(TEMPLATE_SHEETS.instructions);
  instructions.columns = [{ width: 34 }, { width: 14 }, { width: 100 }];
  const headingRows = new Set([
    'HƯỚNG DẪN NHẬP TỪ VỰNG',
    'CÁC CỘT',
    'QUY TẮC NHIỀU NGHĨA / NHIỀU VÍ DỤ',
    'TRÙNG LẶP',
    'LƯU Ý QUAN TRỌNG',
  ]);
  for (const line of INSTRUCTIONS) {
    const row = instructions.addRow(line);
    row.alignment = { wrapText: true, vertical: 'top' };
    if (line.length === 1) {
      // Prose lines span the whole sheet; the field table keeps its three columns.
      instructions.mergeCells(row.number, 1, row.number, 3);
      row.height = Math.max(18, Math.ceil(line[0].length / 135) * 17);
    }
    if (headingRows.has(line[0]))
      row.font = {
        bold: true,
        size: line[0] === INSTRUCTIONS[0]![0] ? 14 : 12,
      };
    if (line[0] === 'CÁC CỘT')
      row.eachCell((cell) => Object.assign(cell, { style: HEADER_STYLE }));
  }

  const sheet = workbook.addWorksheet(TEMPLATE_SHEETS.vocabulary, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const widths = [18, 20, 20, 18, 28, 12, 30, 24, 44, 44, 12];
  sheet.columns = IMPORT_COLUMNS.map((key, index) => ({
    header: key,
    key,
    width: widths[index],
  }));
  sheet
    .getRow(1)
    .eachCell((cell) => Object.assign(cell, { style: HEADER_STYLE }));
  sheet.getRow(1).height = 22;
  for (const row of SAMPLE_ROWS) sheet.addRow(row);
  // Text format everywhere so IPA like "/bʊk/" or codes are never reinterpreted.
  IMPORT_COLUMNS.forEach((_key, index) => {
    sheet.getColumn(index + 1).numFmt = '@';
  });

  const allowed = workbook.addWorksheet(TEMPLATE_SHEETS.allowedValues);
  allowed.columns = [
    { header: 'part_of_speech', width: 22 },
    { width: 4 },
    { header: 'cefr_level', width: 14 },
    { width: 4 },
    { header: 'status', width: 12 },
    { width: 4 },
    { header: 'categories (active)', width: 40 },
  ];
  allowed
    .getRow(1)
    .eachCell((cell) => Object.assign(cell, { style: HEADER_STYLE }));
  POS_TEMPLATE_VALUES.forEach((value, index) => {
    allowed.getCell(index + 2, 1).value = value;
  });
  CEFR_VALUES.forEach((value, index) => {
    allowed.getCell(index + 2, 3).value = value;
  });
  ['ACTIVE', 'INACTIVE'].forEach((value, index) => {
    allowed.getCell(index + 2, 5).value = value;
  });
  categories.forEach((category, index) => {
    // ExcelJS writes strings as strings; a leading "=" can never become a formula.
    allowed.getCell(index + 2, 7).value = category.name;
  });

  // Optional dropdowns (Excel/LibreOffice); the parser never relies on them.
  const list = (column: string, last: number) => ({
    type: 'list' as const,
    allowBlank: true,
    formulae: [
      `'${TEMPLATE_SHEETS.allowedValues}'!$${column}$2:$${column}$${last}`,
    ],
  });
  for (let row = 2; row <= 1001; row += 1) {
    sheet.getCell(row, 4).dataValidation = list(
      'A',
      1 + POS_TEMPLATE_VALUES.length,
    );
    sheet.getCell(row, 6).dataValidation = list('C', 1 + CEFR_VALUES.length);
    sheet.getCell(row, 11).dataValidation = list('E', 3);
  }
  workbook.views = [
    {
      activeTab: 1,
      x: 0,
      y: 0,
      width: 10000,
      height: 20000,
      firstSheet: 0,
      visibility: 'visible',
    },
  ];
  return toBuffer(workbook);
}

/** Tabular XLSX (error reports). Values are literal strings, so formulas cannot execute. */
export async function buildTableWorkbook(
  sheetName: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null>>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = headers.map((header) => ({ header, key: header, width: 28 }));
  sheet
    .getRow(1)
    .eachCell((cell) => Object.assign(cell, { style: HEADER_STYLE }));
  for (const row of rows)
    sheet.addRow(
      row.map((value) =>
        value === null ? '' : typeof value === 'number' ? value : String(value),
      ),
    );
  return toBuffer(workbook);
}

export const POS_LABEL_LIST = Object.values(PartOfSpeech).map(
  (value) => PART_OF_SPEECH_LABELS[value],
);
