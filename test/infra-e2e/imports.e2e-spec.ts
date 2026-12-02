import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import { AuditLog } from '../../src/database/entities/audit-log.entity.js';
import { Role } from '../../src/database/entities/enums.js';
import { ImportMaintenanceService } from '../../src/modules/vocabulary-imports/import-maintenance.service.js';
import { parseCsv } from '../../src/modules/vocabulary-imports/csv-parser.js';
import { TestApp } from '../setup/app-harness.js';

const HEADERS = [
  'word',
  'ipa_us',
  'ipa_uk',
  'part_of_speech',
  'meaning_vi',
  'cefr_level',
  'categories',
  'usage_note',
  'example_en',
  'example_vi',
  'status',
];
type Row = Record<string, string>;
const row = (over: Row = {}): Row => ({
  word: 'apple',
  ipa_us: '/ˈæp.əl/',
  ipa_uk: '',
  part_of_speech: 'noun',
  meaning_vi: 'quả táo',
  cefr_level: 'A1',
  categories: 'Food & Drink',
  usage_note: '',
  example_en: 'I eat an apple.',
  example_vi: 'Tôi ăn một quả táo.',
  status: '',
  ...over,
});
const quote = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
const csv = (rows: Row[], headers: string[] = HEADERS) =>
  Buffer.from(
    `﻿${[headers.join(','), ...rows.map((item) => headers.map((header) => quote(item[header] ?? '')).join(','))].join('\r\n')}\r\n`,
    'utf8',
  );
async function xlsx(sheets: Record<string, string[][]>): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets))
    workbook.addWorksheet(name).addRows(rows);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
const table = (rows: Row[]): string[][] => [
  HEADERS,
  ...rows.map((item) => HEADERS.map((header) => item[header] ?? '')),
];

describe('vocabulary import workflow (real PostgreSQL, production modules)', () => {
  let t: TestApp;
  let admin: Awaited<ReturnType<TestApp['actor']>>;
  let superAdmin: Awaited<ReturnType<TestApp['actor']>>;
  const unique = () => randomUUID().slice(0, 6);
  const counts = async () => {
    const [value]: Array<Record<string, string>> = await t.source.query(
      `SELECT (SELECT count(*) FROM vocabulary_entries) AS entries, (SELECT count(*) FROM vocabulary_senses) AS senses, (SELECT count(*) FROM vocabulary_examples) AS examples, (SELECT count(*) FROM vocabulary_sense_categories) AS links`,
    );
    return Object.fromEntries(
      Object.entries(value!).map(([key, item]) => [key, Number(item)]),
    ) as { entries: number; senses: number; examples: number; links: number };
  };

  const upload = (
    buffer: Buffer,
    filename: string,
    token = admin.token,
    contentType?: string,
  ) =>
    t.post('/admin/vocabulary-imports/uploads', {
      token,
      attach: { field: 'file', buffer, filename, contentType },
    });
  const prepare = async (
    buffer: Buffer,
    filename = 'words.csv',
    token = admin.token,
  ) => {
    const uploaded = await upload(buffer, filename, token);
    expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(201);
    const id = uploaded.body.data.importBatchId as string;
    const mapping = await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
      token,
      body: { mapping: uploaded.body.data.suggestedColumnMapping },
    });
    expect(mapping.status, JSON.stringify(mapping.body)).toBe(200);
    const validated = await t.post(`/admin/vocabulary-imports/${id}/validate`, {
      token,
    });
    expect(validated.status, JSON.stringify(validated.body)).toBe(200);
    return {
      id,
      uploaded,
      validation: validated.body.data.validation as Record<string, number>,
    };
  };
  const confirm = (id: string, token = admin.token) =>
    t.post(`/admin/vocabulary-imports/${id}/confirm`, { token });
  const rowsOf = async (id: string, query: Record<string, string> = {}) =>
    (
      await t.get(`/admin/vocabulary-imports/${id}/rows`, {
        token: admin.token,
        query: { limit: 100, ...query },
      })
    ).body.data as Array<{
      rowNumber: number;
      word: string;
      status: string;
      findings: Array<{
        code: string;
        field: string;
        message: string;
        suggestedValue: string | null;
        originalValue: string | null;
      }>;
      result: { status: string; message: string } | null;
    }>;

  beforeAll(async () => {
    t = await TestApp.create({ categories: true });
    admin = await t.actor({ role: Role.ADMIN });
    superAdmin = await t.actor({ role: Role.SUPER_ADMIN });
  });
  afterAll(async () => {
    await t?.dispose();
  });

  describe('templates', () => {
    it('downloads a real CSV file with stable headers, BOM and intact Vietnamese text', async () => {
      const response = await t
        .get('/admin/vocabulary/templates/csv', { token: admin.token })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/^text\/csv/);
      expect(response.headers['content-disposition']).toBe(
        'attachment; filename="vocabulary-import-template.csv"',
      );
      const body = response.body as Buffer;
      expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      const rows = parseCsv(body, {
        maxRows: 100,
        maxColumns: 20,
        maxCellLength: 5000,
      });
      expect(rows[0]!.cells).toEqual(HEADERS);
      const text = body.toString('utf8');
      expect(text).toContain('quả táo');
      expect(text).toContain('đặt chỗ');
      expect(text).toContain('quyển sách');
      expect(
        rows.some(
          (item) => item.cells[0] === 'book' && item.cells[3] === 'verb',
        ),
      ).toBe(true);
      expect(response.body).not.toHaveProperty('success');
    });

    it('downloads a real XLSX with Instructions, Vocabulary and Allowed Values sheets', async () => {
      const response = await t
        .get('/admin/vocabulary/templates/xlsx', { token: admin.token })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(response.headers['content-disposition']).toBe(
        'attachment; filename="vocabulary-import-template.xlsx"',
      );
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(response.body as never);
      expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
        'Instructions',
        'Vocabulary',
        'Allowed Values',
      ]);
      const vocabulary = workbook.getWorksheet('Vocabulary')!;
      expect(vocabulary.getRow(1).values).toEqual([undefined, ...HEADERS]);
      expect(vocabulary.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
      expect(vocabulary.getCell('E2').value).toBe('quả táo');
      expect(vocabulary.getCell('D2').dataValidation?.type).toBe('list');
      expect(vocabulary.rowCount).toBeGreaterThanOrEqual(6);
      const instructions = workbook.getWorksheet('Instructions')!;
      const text = instructions
        .getSheetValues()
        .flat()
        .filter((value): value is string => typeof value === 'string')
        .join(' ');
      expect(text).toContain('HƯỚNG DẪN NHẬP TỪ VỰNG');
      expect(text).toContain('Bắt buộc');
      expect(text).toContain('auxiliary_verb');
      const allowed = workbook.getWorksheet('Allowed Values')!;
      const column = (index: number) =>
        (allowed.getColumn(index).values as Array<string | undefined>)
          .slice(2)
          .filter(Boolean);
      expect(column(1)).toEqual([
        'noun',
        'verb',
        'adjective',
        'adverb',
        'pronoun',
        'preposition',
        'conjunction',
        'interjection',
        'determiner',
        'auxiliary_verb',
        'other',
      ]);
      expect(column(3)).toEqual(['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
      expect(column(5)).toEqual(['ACTIVE', 'INACTIVE']);
      expect(column(7)).toHaveLength(12);
      expect(column(7)).toContain('Food & Drink');
    });

    it('lists only ACTIVE categories in the XLSX allowed values', async () => {
      const topic = await t.post('/admin/vocabulary/categories', {
        token: admin.token,
        body: { name: `Hidden ${unique()}`, status: 'INACTIVE' },
      });
      const response = await t
        .get('/admin/vocabulary/templates/xlsx', { token: admin.token })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(response.body as never);
      const names = (
        workbook.getWorksheet('Allowed Values')!.getColumn(7).values as string[]
      ).slice(2);
      expect(names).not.toContain(topic.body.data.name);
    });

    it('protects both template endpoints and does not wrap files in JSON', async () => {
      expect((await t.get('/admin/vocabulary/templates/csv')).status).toBe(401);
      expect((await t.get('/admin/vocabulary/templates/xlsx')).status).toBe(
        401,
      );
    });

    it('round-trips: the downloaded CSV and XLSX templates import cleanly', async () => {
      for (const kind of ['csv', 'xlsx'] as const) {
        const download = await t
          .get(`/admin/vocabulary/templates/${kind}`, { token: admin.token })
          .buffer(true)
          .parse((res, callback) => {
            const chunks: Buffer[] = [];
            res.on('data', (chunk: Buffer) => chunks.push(chunk));
            res.on('end', () => callback(null, Buffer.concat(chunks)));
          });
        const { validation, uploaded } = await prepare(
          download.body as Buffer,
          `template.${kind}`,
        );
        expect(uploaded.body.data.fileType).toBe(kind.toUpperCase());
        expect(validation).toMatchObject({
          totalRows: 5,
          validRows: 5,
          invalidRows: 0,
          newEntries: 3,
          newSenses: 4,
          newExamples: 5,
        });
      }
    });
  });

  describe('upload', () => {
    it('uploads a valid CSV, stages rows and imports nothing', async () => {
      const before = await counts();
      const response = await upload(
        csv([row({ word: `up-${unique()}` })]),
        'My Words.csv',
      );
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        code: 'IMPORT_UPLOADED',
        statusCode: 201,
      });
      expect(response.body.data).toMatchObject({
        fileName: 'My Words.csv',
        fileType: 'CSV',
        totalRows: 1,
        status: 'UPLOADED',
        detectedColumns: HEADERS,
      });
      expect(response.body.data.fileSize).toBeGreaterThan(50);
      expect(Date.parse(response.body.data.expiresAt)).toBeGreaterThan(
        Date.now() + 23 * 3600_000,
      );
      expect(response.body.data.suggestedColumnMapping).toEqual(
        Object.fromEntries(HEADERS.map((header) => [header, header])),
      );
      expect(await counts()).toEqual(before);
      const staged: Array<{ file_hash: string }> = await t.source.query(
        'SELECT file_hash FROM vocabulary_import_batches WHERE id = $1',
        [response.body.data.importBatchId],
      );
      expect(staged[0]!.file_hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('uploads a valid XLSX and reads the Vocabulary sheet (formulas never executed)', async () => {
      const workbook = new ExcelJS.Workbook();
      workbook.addWorksheet('Instructions').addRow(['ignore me']);
      const sheet = workbook.addWorksheet('Vocabulary');
      sheet.addRows(table([row({ word: `x-${unique()}` })]));
      sheet.getCell('E2').value = {
        formula: '1+1',
        result: 'kết quả đã lưu',
      } as ExcelJS.CellFormulaValue;
      sheet.getCell('I2').value = {
        richText: [{ text: 'Rich ' }, { text: 'text.' }],
      };
      const response = await upload(
        Buffer.from(await workbook.xlsx.writeBuffer()),
        'book.xlsx',
      );
      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        fileType: 'XLSX',
        sheetName: 'Vocabulary',
        totalRows: 1,
      });
      const staged: Array<{ raw: Record<string, string> }> =
        await t.source.query(
          'SELECT raw FROM vocabulary_import_rows WHERE batch_id = $1',
          [response.body.data.importBatchId],
        );
      expect(staged[0]!.raw.meaning_vi).toBe('kết quả đã lưu');
      expect(staged[0]!.raw.example_en).toBe('Rich text.');
    });

    it('selects another worksheet on request; without it the first data sheet is used', async () => {
      const buffer = Buffer.from(
        await xlsx({
          Cover: [['only a title']],
          Data: table([row({ word: `ds-${unique()}` })]),
          Other: [['x']],
        }),
      );
      const implicit = await upload(buffer, 'multi.xlsx');
      // "Cover" is the first non-template sheet and has no data rows.
      expect(implicit.status).toBe(422);
      expect(implicit.body.code).toBe('IMPORT_EMPTY_FILE');
      const explicit = await t.post('/admin/vocabulary-imports/uploads', {
        token: admin.token,
        fields: { sheet: 'Data' },
        attach: { field: 'file', buffer, filename: 'multi.xlsx' },
      });
      expect(explicit.status, JSON.stringify(explicit.body)).toBe(201);
      expect(explicit.body.data).toMatchObject({
        sheetName: 'Data',
        totalRows: 1,
      });
      const missing = await t.post('/admin/vocabulary-imports/uploads', {
        token: admin.token,
        fields: { sheet: 'Nope' },
        attach: { field: 'file', buffer, filename: 'multi.xlsx' },
      });
      expect(missing.status).toBe(422);
    });

    it('requires a file and rejects empty uploads', async () => {
      const none = await t.post('/admin/vocabulary-imports/uploads', {
        token: admin.token,
        body: {},
      });
      expect(none.status).toBe(400);
      expect(none.body.code).toBe('IMPORT_FILE_REQUIRED');
      const empty = await upload(Buffer.alloc(0), 'empty.csv');
      expect(empty.status).toBe(422);
      expect(empty.body.code).toBe('IMPORT_EMPTY_FILE');
      const headerOnly = await upload(csv([]), 'headers.csv');
      expect(headerOnly.body.code).toBe('IMPORT_EMPTY_FILE');
    });

    it.each([
      ['notes.txt', Buffer.from('hello'), 'text/plain'],
      [
        'tool.exe',
        Buffer.from('MZ\u0090\u0000\u0003'),
        'application/x-msdownload',
      ],
      ['archive.zip', Buffer.from('PK\u0003\u0004zip'), 'application/zip'],
      [
        'legacy.xls',
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]),
        'application/vnd.ms-excel',
      ],
      ['sneaky.csv', Buffer.from('%PDF-1.7 binary'), 'text/csv'],
      [
        'renamed.csv',
        Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(30)]),
        'text/csv',
      ],
      [
        'fake.xlsx',
        Buffer.from('just text, not a zip'),
        'application/octet-stream',
      ],
      ['noextension', Buffer.from('word,x'), 'text/csv'],
    ])(
      'rejects %s by extension and real content (415)',
      async (name, buffer, type) => {
        const response = await upload(buffer, name, admin.token, type);
        expect(response.status, name).toBe(415);
        expect(response.body.code).toBe('IMPORT_INVALID_FILE_TYPE');
      },
    );

    it('rejects corrupted workbooks, zips that are not workbooks and unreadable CSV (422)', async () => {
      const good = await xlsx({ Vocabulary: table([row()]) });
      const truncated = good.subarray(0, Math.floor(good.length / 2));
      expect((await upload(truncated, 'cut.xlsx')).body.code).toBe(
        'IMPORT_FILE_CORRUPTED',
      );
      const notWorkbook = await upload(
        Buffer.concat([
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          Buffer.alloc(40, 1),
        ]),
        'junk.xlsx',
      );
      expect(notWorkbook.status).toBe(422);
      expect(notWorkbook.body.code).toBe('IMPORT_FILE_CORRUPTED');
      expect(
        (await upload(Buffer.from('word,ipa_us\n1,\u0000'), 'nul.csv')).body
          .code,
      ).toBe('IMPORT_FILE_CORRUPTED');
      expect(
        (
          await upload(
            Buffer.from([0x77, 0x2c, 0xff, 0xfe, 0x0a, 0x31]),
            'latin.csv',
          )
        ).body.code,
      ).toBe('IMPORT_FILE_CORRUPTED');
      expect(
        (await upload(Buffer.from('a,b\n"unterminated'), 'quote.csv')).body
          .code,
      ).toBe('IMPORT_FILE_CORRUPTED');
    });

    it('rejects a decompression-bomb workbook structure before parsing it', async () => {
      const real = Buffer.from(await xlsx({ Vocabulary: table([row()]) }));
      // Forge a huge uncompressed size into the first central-directory record.
      const eocd = real.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
      const centralOffset = real.readUInt32LE(eocd + 16);
      real.writeUInt32LE(900_000_000, centralOffset + 24);
      const response = await upload(real, 'bomb.xlsx');
      expect(response.status).toBe(422);
      expect(response.body.code).toBe('IMPORT_FILE_CORRUPTED');
    });

    it('requires the right permission and authentication', async () => {
      const response = await t.post('/admin/vocabulary-imports/uploads', {
        attach: { field: 'file', buffer: csv([row()]), filename: 'a.csv' },
      });
      expect(response.status).toBe(401);
    });

    it('limits unfinished batches per administrator (429)', async () => {
      const arena = await TestApp.create({
        categories: true,
        env: { IMPORT_MAX_ACTIVE_BATCHES: '5' },
      });
      try {
        const actor = await arena.actor({ role: Role.ADMIN });
        const send = () =>
          arena.post('/admin/vocabulary-imports/uploads', {
            token: actor.token,
            attach: {
              field: 'file',
              buffer: csv([row({ word: `cap-${unique()}` })]),
              filename: 'cap.csv',
            },
          });
        for (let index = 0; index < 5; index += 1)
          expect((await send()).status).toBe(201);
        const sixth = await send();
        expect(sixth.status).toBe(429);
        expect(sixth.body.code).toBe('RATE_LIMIT_EXCEEDED');
        expect(sixth.body.message).toContain('quá nhiều lô nhập dữ liệu');
      } finally {
        await arena.dispose();
      }
    });
  });

  describe('configurable limits', () => {
    it('rejects oversized files (413) and too many rows (422) using the configured limits', async () => {
      const small = await TestApp.create({
        categories: true,
        env: { IMPORT_MAX_FILE_SIZE_BYTES: '2048', IMPORT_MAX_ROWS: '3' },
      });
      try {
        const actor = await small.actor({ role: Role.ADMIN });
        const send = (buffer: Buffer, name: string) =>
          small.post('/admin/vocabulary-imports/uploads', {
            token: actor.token,
            attach: { field: 'file', buffer, filename: name },
          });
        const big = await send(
          Buffer.from(`word\n${'x'.repeat(4096)}`),
          'big.csv',
        );
        expect(big.status).toBe(413);
        expect(big.body).toMatchObject({
          code: 'IMPORT_FILE_TOO_LARGE',
          success: false,
        });
        const many = await send(
          csv(
            Array.from({ length: 4 }, (_, index) => row({ word: `w${index}` })),
          ),
          'many.csv',
        );
        expect(many.status).toBe(422);
        expect(many.body.code).toBe('IMPORT_ROW_LIMIT_EXCEEDED');
        const exact = await send(
          csv(
            Array.from({ length: 3 }, (_, index) =>
              row({ word: `ok${index}` }),
            ),
          ),
          'exact.csv',
        );
        expect(exact.status).toBe(201);
      } finally {
        await small.dispose();
      }
    });
  });

  describe('column mapping', () => {
    it('saves a mapping for external headers and reports missing optional columns', async () => {
      const headers = [
        'Headword',
        'IPA',
        'POS',
        'Nghĩa',
        'Example',
        'Translation',
      ];
      const buffer = Buffer.from(
        `${headers.join(',')}\n${['tea', '/tiː/', 'noun', 'trà', 'I like tea.', 'Tôi thích trà.'].join(',')}\n`,
      );
      const uploaded = await upload(buffer, 'ext.csv');
      const id = uploaded.body.data.importBatchId as string;
      expect(uploaded.body.data.suggestedColumnMapping).toMatchObject({
        word: 'Headword',
        ipa_us: 'IPA',
        part_of_speech: 'POS',
        example_en: 'Example',
        example_vi: 'Translation',
        meaning_vi: 'Nghĩa',
      });
      const mapping = {
        word: 'Headword',
        ipa_us: 'IPA',
        part_of_speech: 'POS',
        meaning_vi: 'Nghĩa',
        example_en: 'Example',
        example_vi: 'Translation',
      };
      const saved = await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
        token: admin.token,
        body: { mapping },
      });
      expect(saved.status).toBe(200);
      expect(saved.body.data).toMatchObject({
        batchId: id,
        status: 'MAPPED',
        nextAllowedOperation: 'VALIDATE',
      });
      expect(saved.body.data.missingOptionalColumns).toEqual([
        'ipa_uk',
        'cefr_level',
        'categories',
        'usage_note',
        'status',
      ]);
      expect(saved.body.data.mapping.word).toBe('Headword');
      const validated = await t.post(
        `/admin/vocabulary-imports/${id}/validate`,
        { token: admin.token },
      );
      expect(validated.body.data.validation).toMatchObject({
        validRows: 1,
        newEntries: 1,
      });
    });

    it('rejects invalid mappings with field-level errors', async () => {
      const uploaded = await upload(
        csv([row({ word: `m-${unique()}` })]),
        'map.csv',
      );
      const id = uploaded.body.data.importBatchId as string;
      const base = uploaded.body.data.suggestedColumnMapping as Record<
        string,
        string
      >;
      const put = (mapping: Record<string, unknown>) =>
        t.put(`/admin/vocabulary-imports/${id}/mapping`, {
          token: admin.token,
          body: { mapping },
        });
      const missing = await put({ ...base, word: null });
      expect(missing.status).toBe(422);
      expect(missing.body.code).toBe('IMPORT_REQUIRED_COLUMN_MISSING');
      expect(missing.body.errors).toContainEqual(
        expect.objectContaining({ field: 'mapping.word' }),
      );
      const unknownTarget = await put({ ...base, bogus: 'word' });
      expect(unknownTarget.body.code).toBe('IMPORT_INVALID_MAPPING');
      expect(unknownTarget.body.errors[0]).toMatchObject({
        field: 'mapping.bogus',
        code: 'UNKNOWN_TARGET',
      });
      const unknownSource = await put({ ...base, word: 'no_such_column' });
      expect(unknownSource.body.errors[0]).toMatchObject({
        field: 'mapping.word',
        code: 'UNKNOWN_SOURCE_COLUMN',
      });
      const duplicate = await put({ ...base, ipa_uk: 'ipa_us' });
      expect(duplicate.body.errors[0]).toMatchObject({
        field: 'mapping.ipa_uk',
        code: 'DUPLICATE_SOURCE',
      });
      expect((await put({ ...base, word: 5 })).body.errors[0].code).toBe(
        'INVALID_TYPE',
      );
      expect(
        (
          await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
            token: admin.token,
            body: {},
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
            token: admin.token,
            body: { mapping: base, extra: 1 },
          })
        ).status,
      ).toBe(422);
      expect(
        (await t.get(`/admin/vocabulary-imports/${id}`, { token: admin.token }))
          .body.data.status,
      ).toBe('UPLOADED');
    });

    it('requires a mapping before validation and resets validation when re-mapped', async () => {
      const uploaded = await upload(
        csv([row({ word: `rm-${unique()}` })]),
        'rm.csv',
      );
      const id = uploaded.body.data.importBatchId as string;
      const early = await t.post(`/admin/vocabulary-imports/${id}/validate`, {
        token: admin.token,
      });
      expect(early.status).toBe(422);
      expect(early.body.code).toBe('IMPORT_INVALID_MAPPING');
      const preview = await t.get(`/admin/vocabulary-imports/${id}/preview`, {
        token: admin.token,
      });
      expect(preview.status).toBe(409);
      expect(preview.body.code).toBe('IMPORT_NOT_VALIDATED');
      await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
        token: admin.token,
        body: { mapping: uploaded.body.data.suggestedColumnMapping },
      });
      await t.post(`/admin/vocabulary-imports/${id}/validate`, {
        token: admin.token,
      });
      expect(
        (await t.get(`/admin/vocabulary-imports/${id}`, { token: admin.token }))
          .body.data.status,
      ).toBe('VALIDATED');
      await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
        token: admin.token,
        body: { mapping: uploaded.body.data.suggestedColumnMapping },
      });
      const detail = await t.get(`/admin/vocabulary-imports/${id}`, {
        token: admin.token,
      });
      expect(detail.body.data).toMatchObject({
        status: 'MAPPED',
        validation: null,
        nextAllowedOperation: 'VALIDATE',
      });
      expect((await confirm(id)).body.code).toBe('IMPORT_NOT_VALIDATED');
    });
  });

  describe('validation and preview', () => {
    it('reports field errors with row numbers, original values and suggestions', async () => {
      const tag = unique();
      const { id, validation } = await prepare(
        csv([
          row({ word: `ok-${tag}` }),
          row({ word: `bad-pos-${tag}`, part_of_speech: 'nounn' }),
          row({ word: `bad-cefr-${tag}`, cefr_level: 'B3' }),
          row({
            word: `bad-cat-${tag}`,
            categories: 'Food & Drink | Business English 999',
          }),
          row({ word: '', ipa_us: '' }),
          row({ word: `no-ex-${tag}`, example_en: '', example_vi: '' }),
          row({ word: `bad-status-${tag}`, status: 'ARCHIVED' }),
        ]),
      );
      expect(validation).toMatchObject({
        totalRows: 7,
        validRows: 1,
        invalidRows: 6,
        duplicateRows: 0,
        conflictRows: 0,
        newEntries: 1,
        newSenses: 1,
        newExamples: 1,
      });
      const rows = await rowsOf(id);
      const find = (n: number) => rows.find((item) => item.rowNumber === n)!;
      expect(find(2).status).toBe('VALID');
      expect(find(3).findings[0]).toMatchObject({
        field: 'part_of_speech',
        code: 'INVALID_PART_OF_SPEECH',
        message: "Loại từ 'nounn' không hợp lệ.",
        originalValue: 'nounn',
        suggestedValue: 'noun',
      });
      expect(find(4).findings[0]).toMatchObject({
        field: 'cefr_level',
        code: 'INVALID_CEFR_LEVEL',
      });
      expect(find(5).findings[0]).toMatchObject({
        field: 'categories',
        code: 'UNKNOWN_CATEGORY',
        message: "Chủ đề 'Business English 999' chưa tồn tại trong hệ thống.",
      });
      expect(
        find(6)
          .findings.map((finding) => finding.field)
          .sort(),
      ).toEqual(['ipa_us', 'word']);
      expect(
        find(7)
          .findings.map((finding) => finding.field)
          .sort(),
      ).toEqual(['example_en', 'example_vi']);
      expect(find(8).findings[0].code).toBe('INVALID_STATUS');
    });

    it('groups repeated rows into one entry, two senses and three examples (not three entries)', async () => {
      const word = `book-${unique()}`;
      const { id, validation } = await prepare(
        csv([
          row({
            word,
            ipa_us: '/bʊk/',
            meaning_vi: 'quyển sách',
            example_en: 'Example A.',
            example_vi: 'Ví dụ A.',
          }),
          row({
            word: word.toUpperCase(),
            ipa_us: '/bʊk/',
            meaning_vi: 'Quyển  sách',
            example_en: 'Example B.',
            example_vi: 'Ví dụ B.',
          }),
          row({
            word,
            ipa_us: '/bʊk/',
            part_of_speech: 'verb',
            meaning_vi: 'đặt chỗ',
            cefr_level: 'A2',
            categories: 'Travel & Transportation',
            example_en: 'Example C.',
            example_vi: 'Ví dụ C.',
          }),
        ]),
      );
      expect(validation).toMatchObject({
        totalRows: 3,
        validRows: 3,
        newEntries: 1,
        newSenses: 2,
        newExamples: 3,
      });
      const preview = await t.get(`/admin/vocabulary-imports/${id}/preview`, {
        token: admin.token,
      });
      expect(preview.status).toBe(200);
      expect(preview.body.code).toBe('IMPORT_PREVIEW_FETCHED');
      expect(preview.body.data.groups).toHaveLength(1);
      expect(preview.body.data.groups[0]).toMatchObject({
        word,
        action: 'CREATE',
      });
      expect(
        preview.body.data.groups[0].senses.map(
          (sense: { examples: number }) => sense.examples,
        ),
      ).toEqual([2, 1]);
      expect(preview.body.data.validation).toMatchObject({
        newEntries: 1,
        newSenses: 2,
        newExamples: 3,
      });
      expect(preview.body.meta.pagination).toMatchObject({ totalItems: 3 });
    });

    it('detects exact duplicates in the file, existing data and keeps existing content', async () => {
      const word = `dup-${unique()}`;
      const created = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/dʌp/',
              meaningVi: 'bản sao',
              cefrLevel: 'B1',
              examples: [
                { exampleEn: 'Existing example.', exampleVi: 'Ví dụ đã có.' },
              ],
            },
          ],
        },
      });
      expect(created.status).toBe(201);
      const { id, validation } = await prepare(
        csv([
          row({
            word,
            ipa_us: '/dʌp/',
            meaning_vi: 'bản sao',
            cefr_level: 'B1',
            categories: '',
            example_en: 'Existing example.',
            example_vi: 'Ví dụ đã có.',
          }),
          row({
            word,
            ipa_us: '/dʌp/',
            meaning_vi: 'bản sao',
            cefr_level: 'B1',
            categories: '',
            example_en: 'A brand new example.',
            example_vi: 'Ví dụ mới.',
          }),
          row({
            word,
            ipa_us: '/dʌp/',
            meaning_vi: 'bản sao',
            cefr_level: 'B1',
            categories: '',
            example_en: 'A brand new example.',
            example_vi: 'Ví dụ mới.',
          }),
          row({
            word,
            ipa_us: '/dʌp/',
            part_of_speech: 'verb',
            meaning_vi: 'sao chép',
            cefr_level: '',
            categories: '',
            example_en: 'Copy it.',
            example_vi: 'Sao chép nó.',
          }),
        ]),
      );
      expect(validation).toMatchObject({
        totalRows: 4,
        validRows: 2,
        duplicateRows: 2,
        newEntries: 0,
        newSenses: 1,
        newExamples: 2,
      });
      const rows = await rowsOf(id);
      expect(rows.map((item) => item.status)).toEqual([
        'DUPLICATE',
        'VALID',
        'DUPLICATE',
        'VALID',
      ]);
      expect(rows[2]!.findings[0]!.message).toContain('dòng 3');
    });

    it('flags IPA/CEFR conflicts with existing senses and conflicts between rows', async () => {
      const word = `conf-${unique()}`;
      await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/kɒnf/',
              meaningVi: 'xung đột',
              cefrLevel: 'A2',
              examples: [{ exampleEn: 'Orig.', exampleVi: 'Gốc.' }],
            },
          ],
        },
      });
      const other = `conf2-${unique()}`;
      const { id, validation } = await prepare(
        csv([
          row({
            word,
            ipa_us: '/different/',
            meaning_vi: 'xung đột',
            cefr_level: 'A2',
            categories: '',
            example_en: 'One.',
            example_vi: '1',
          }),
          row({
            word,
            ipa_us: '/kɒnf/',
            meaning_vi: 'xung đột',
            cefr_level: 'C1',
            categories: '',
            example_en: 'Two.',
            example_vi: '2',
          }),
          row({
            word: other,
            ipa_us: '/a/',
            meaning_vi: 'x',
            cefr_level: 'A1',
            categories: '',
            example_en: 'Three.',
            example_vi: '3',
          }),
          row({
            word: other,
            ipa_us: '/b/',
            meaning_vi: 'x',
            cefr_level: 'A1',
            categories: '',
            example_en: 'Four.',
            example_vi: '4',
          }),
        ]),
      );
      expect(validation).toMatchObject({
        totalRows: 4,
        conflictRows: 4,
        validRows: 0,
        newEntries: 0,
      });
      const rows = await rowsOf(id);
      expect(rows[0]!.findings[0]!.message).toContain(
        'Dữ liệu nhập không khớp với nghĩa từ vựng đã tồn tại',
      );
      expect(rows[1]!.findings.map((finding) => finding.code)).toContain(
        'CEFR_CONFLICT',
      );
      expect(rows[2]!.findings[0]!.code).toBe('IPA_CONFLICT');
      expect((await confirm(id)).body.code).toBe('IMPORT_INVALID_ROW');
    });

    it('flags archived entries instead of creating duplicates', async () => {
      const word = `arch-${unique()}`;
      const entry = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/a/',
              meaningVi: 'a',
              examples: [{ exampleEn: 'A.', exampleVi: 'A.' }],
            },
          ],
        },
      });
      await t.delete(`/admin/vocabulary/${entry.body.data.id}`, {
        token: admin.token,
      });
      const { id, validation } = await prepare(csv([row({ word })]));
      expect(validation).toMatchObject({ conflictRows: 1, validRows: 0 });
      const rows = await rowsOf(id);
      expect(rows[0]!.findings[0]).toMatchObject({ code: 'ARCHIVED_ENTRY' });
      expect(rows[0]!.findings[0]!.message).toContain('khôi phục');
    });

    it('never mutates vocabulary during upload, mapping, validation or preview (spec §25.15)', async () => {
      const before = await counts();
      const words = Array.from({ length: 3 }, () => `ro-${unique()}`);
      const { id } = await prepare(csv(words.map((word) => row({ word }))));
      await t.get(`/admin/vocabulary-imports/${id}/preview`, {
        token: admin.token,
      });
      await t.get(`/admin/vocabulary-imports/${id}/rows`, {
        token: admin.token,
      });
      expect(await counts()).toEqual(before);
      const existing: unknown[] = await t.source.query(
        'SELECT 1 FROM vocabulary_entries WHERE normalized_word = ANY($1)',
        [words],
      );
      expect(existing).toHaveLength(0);
    });

    it('supports paging, search and status filters over rows and preview', async () => {
      const tag = unique();
      const { id } = await prepare(
        csv([
          row({ word: `pg-${tag}-a` }),
          row({ word: `pg-${tag}-b`, part_of_speech: 'zzz' }),
          row({ word: `pg-${tag}-c` }),
        ]),
      );
      const page1 = await t.get(`/admin/vocabulary-imports/${id}/rows`, {
        token: admin.token,
        query: { limit: 10, page: 1, status: 'invalid' },
      });
      expect(page1.body.data).toHaveLength(1);
      expect(page1.body.meta.pagination).toMatchObject({ totalItems: 1 });
      expect(page1.body.meta.filters).toMatchObject({ status: 'INVALID' });
      const searched = await t.get(`/admin/vocabulary-imports/${id}/rows`, {
        token: admin.token,
        query: { search: `${tag}-c` },
      });
      expect(
        searched.body.data.map((item: { word: string }) => item.word),
      ).toEqual([`pg-${tag}-c`]);
      const preview = await t.get(`/admin/vocabulary-imports/${id}/preview`, {
        token: admin.token,
        query: { limit: 10, status: 'VALID' },
      });
      expect(preview.body.data.rows).toHaveLength(2);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${id}/rows`, {
            token: admin.token,
            query: { status: 'NOPE' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${id}/rows`, {
            token: admin.token,
            query: { limit: 1000 },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${randomUUID()}/rows`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('IMPORT_BATCH_NOT_FOUND');
    });
  });

  describe('confirmation', () => {
    it('imports valid rows, skips invalid and duplicate rows, preserves existing data and reports exact counts', async () => {
      const tag = unique();
      const existingWord = `exist-${tag}`;
      const existing = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word: existingWord,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/ɪɡ/',
              meaningVi: 'có sẵn',
              cefrLevel: 'A2',
              examples: [{ exampleEn: 'Old example.', exampleVi: 'Ví dụ cũ.' }],
            },
          ],
        },
      });
      const before = await counts();
      const newWord = `new-${tag}`;
      const { id } = await prepare(
        csv([
          row({
            word: newWord,
            example_en: 'New one.',
            example_vi: 'Mới một.',
          }),
          row({
            word: newWord,
            example_en: 'New two.',
            example_vi: 'Mới hai.',
          }),
          row({
            word: newWord,
            part_of_speech: 'verb',
            meaning_vi: 'làm mới',
            cefr_level: '',
            categories: 'Daily Life',
            example_en: 'Renew it.',
            example_vi: 'Làm mới nó.',
          }),
          row({ word: `bad-${tag}`, part_of_speech: 'zzz' }),
          row({
            word: existingWord,
            ipa_us: '/ɪɡ/',
            meaning_vi: 'có sẵn',
            cefr_level: 'A2',
            categories: '',
            example_en: 'Old example.',
            example_vi: 'Ví dụ cũ.',
          }),
          row({
            word: existingWord,
            ipa_us: '/ɪɡ/',
            meaning_vi: 'có sẵn',
            cefr_level: 'A2',
            categories: '',
            example_en: 'Appended example.',
            example_vi: 'Ví dụ thêm.',
          }),
          row({
            word: existingWord,
            ipa_us: '/ɪɡ/',
            part_of_speech: 'adjective',
            meaning_vi: 'đang tồn tại',
            cefr_level: '',
            categories: '',
            example_en: 'Existing sense.',
            example_vi: 'Nghĩa mới.',
          }),
        ]),
      );
      const response = await confirm(id);
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(response.body).toMatchObject({
        code: 'IMPORT_CONFIRMED',
        statusCode: 200,
      });
      expect(response.body.data).toMatchObject({
        batchId: id,
        status: 'PARTIALLY_COMPLETED',
        totalRows: 7,
        importedRows: 5,
        skippedRows: 2,
        failedRows: 0,
        createdEntries: 1,
        createdSenses: 3,
        createdExamples: 5,
      });
      expect(response.body.data.startedAt).toEqual(expect.any(String));
      expect(response.body.data.completedAt).toEqual(expect.any(String));
      expect(await counts()).toEqual({
        entries: before.entries + 1,
        senses: before.senses + 3,
        examples: before.examples + 5,
        links: before.links + 2,
      });
      const created = (
        await t.get('/admin/vocabulary', {
          token: admin.token,
          query: { search: newWord },
        })
      ).body.data[0];
      const detail = (
        await t.get(`/admin/vocabulary/${created.id}`, { token: admin.token })
      ).body.data;
      expect(
        detail.senses.map(
          (sense: { partOfSpeech: string; examples: unknown[] }) => [
            sense.partOfSpeech,
            sense.examples.length,
          ],
        ),
      ).toEqual([
        ['NOUN', 2],
        ['VERB', 1],
      ]);
      expect(
        detail.senses[0].categories.map(
          (category: { slug: string }) => category.slug,
        ),
      ).toEqual(['food-drink']);
      expect(detail.senses[1].cefrLevel).toBeNull();
      // Existing entry: same id and sense ids, original example untouched, new content appended.
      const after = (
        await t.get(`/admin/vocabulary/${existing.body.data.id}`, {
          token: admin.token,
        })
      ).body.data;
      expect(after.id).toBe(existing.body.data.id);
      expect(after.senses[0].id).toBe(existing.body.data.senses[0].id);
      expect(
        after.senses[0].examples.map(
          (item: { exampleEn: string }) => item.exampleEn,
        ),
      ).toEqual(['Old example.', 'Appended example.']);
      expect(after.senses[0].examples[0].id).toBe(
        existing.body.data.senses[0].examples[0].id,
      );
      expect(after.senses).toHaveLength(2);
      expect(after.senses[0]).toMatchObject({ ipaUS: '/ɪɡ/', cefrLevel: 'A2' });
      expect(after.version).toBe(existing.body.data.version + 1);
      // Per-row results.
      const rows = await rowsOf(id);
      expect(rows.map((item) => item.result?.status)).toEqual([
        'IMPORTED',
        'IMPORTED',
        'IMPORTED',
        'SKIPPED',
        'SKIPPED',
        'IMPORTED',
        'IMPORTED',
      ]);
      expect(rows[3]!.result!.message).toContain('Loại từ');
      const detailBatch = await t.get(`/admin/vocabulary-imports/${id}`, {
        token: admin.token,
      });
      expect(detailBatch.body.data).toMatchObject({
        status: 'PARTIALLY_COMPLETED',
        importedRows: 5,
        skippedRows: 2,
        failedRows: 0,
      });
      expect((await rowsOf(id, { status: 'IMPORTED' })).length).toBe(5);
      const logs = await t.source
        .getRepository(AuditLog)
        .find({ where: { targetId: id } });
      expect(logs.map((log) => log.action).sort()).toEqual([
        'IMPORT_COMPLETED',
        'IMPORT_CONFIRMED',
      ]);
      expect(
        logs.find((log) => log.action === 'IMPORT_COMPLETED')!.metadata,
      ).toMatchObject({
        importedRows: 5,
        createdEntries: 1,
        createdSenses: 3,
        createdExamples: 5,
      });
    });

    it('reports COMPLETED when nothing was skipped', async () => {
      const { id } = await prepare(csv([row({ word: `full-${unique()}` })]));
      const response = await confirm(id);
      expect(response.body.data).toMatchObject({
        status: 'COMPLETED',
        importedRows: 1,
        skippedRows: 0,
        createdEntries: 1,
      });
    });

    it('is idempotent: confirming again returns the stored result and writes nothing', async () => {
      const { id } = await prepare(csv([row({ word: `idem-${unique()}` })]));
      const first = await confirm(id);
      const before = await counts();
      const second = await confirm(id);
      expect(second.status).toBe(200);
      expect(second.body.data).toEqual(first.body.data);
      expect(await counts()).toEqual(before);
      expect(
        (
          await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
            token: admin.token,
            body: { mapping: {} },
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await t.post(`/admin/vocabulary-imports/${id}/validate`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('IMPORT_BATCH_ALREADY_CONFIRMED');
    });

    it('prevents concurrent double-confirm from importing twice', async () => {
      const words = Array.from(
        { length: 30 },
        (_, index) => `con-${unique()}-${index}`,
      );
      const { id } = await prepare(csv(words.map((word) => row({ word }))));
      const before = await counts();
      const results = await Promise.all(
        Array.from({ length: 4 }, () => confirm(id)),
      );
      const statuses = results
        .map((result) => result.status)
        .sort((a, b) => a - b);
      expect(
        statuses.filter((status) => status === 200).length,
      ).toBeGreaterThanOrEqual(1);
      for (const result of results)
        if (result.status !== 200)
          expect(['IMPORT_BATCH_ALREADY_CONFIRMED']).toContain(
            result.body.code,
          );
      const after = await counts();
      expect(after.entries - before.entries).toBe(30);
      expect(after.examples - before.examples).toBe(30);
      const ok = results.filter((result) => result.status === 200);
      for (const result of ok)
        expect(result.body.data).toMatchObject({
          createdEntries: 30,
          importedRows: 30,
        });
    });

    it('revalidates at confirm time: a word created after the preview is appended to, never duplicated', async () => {
      const word = `late-${unique()}`;
      const { id, validation } = await prepare(
        csv([
          row({
            word,
            meaning_vi: 'muộn',
            example_en: 'Late.',
            example_vi: 'Muộn.',
          }),
        ]),
      );
      expect(validation.newEntries).toBe(1);
      const other = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'VERB',
              ipaUS: '/l/',
              meaningVi: 'trễ',
              examples: [{ exampleEn: 'Be late.', exampleVi: 'Trễ.' }],
            },
          ],
        },
      });
      expect(other.status).toBe(201);
      const response = await confirm(id);
      expect(response.body.data).toMatchObject({
        status: 'COMPLETED',
        createdEntries: 0,
        createdSenses: 1,
        createdExamples: 1,
        importedRows: 1,
      });
      const rows: unknown[] = await t.source.query(
        'SELECT 1 FROM vocabulary_entries WHERE normalized_word = $1',
        [word],
      );
      expect(rows).toHaveLength(1);
      const detail = (
        await t.get(`/admin/vocabulary/${other.body.data.id}`, {
          token: admin.token,
        })
      ).body.data;
      expect(detail.senses).toHaveLength(2);
    });

    it('skips rows whose entry was archived after validation and reports the reason', async () => {
      const word = `arch2-${unique()}`;
      const entry = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/a/',
              meaningVi: 'a',
              examples: [{ exampleEn: 'A.', exampleVi: 'A.' }],
            },
          ],
        },
      });
      const { id } = await prepare(
        csv([
          row({ word, meaning_vi: 'b', example_en: 'B.', example_vi: 'B.' }),
          row({ word: `fresh-${unique()}` }),
        ]),
      );
      await t.delete(`/admin/vocabulary/${entry.body.data.id}`, {
        token: admin.token,
      });
      const response = await confirm(id);
      expect(response.body.data).toMatchObject({
        status: 'PARTIALLY_COMPLETED',
        importedRows: 1,
        skippedRows: 1,
      });
      const rows = await rowsOf(id);
      expect(rows[0]!.status).toBe('CONFLICT');
      expect(rows[0]!.result).toMatchObject({ status: 'SKIPPED' });
    });

    it('re-checks categories at confirm: a category archived after validation gets no new links', async () => {
      const topic = await t.post('/admin/vocabulary/categories', {
        token: admin.token,
        body: { name: `Late Topic ${unique()}` },
      });
      const keep = `keep-${unique()}`;
      const { id } = await prepare(
        csv([
          row({
            word: `late-cat-${unique()}`,
            categories: topic.body.data.name,
          }),
          row({ word: keep, categories: '' }),
        ]),
      );
      await t.delete(`/admin/vocabulary/categories/${topic.body.data.id}`, {
        token: admin.token,
      });
      const response = await confirm(id);
      expect(response.body.data).toMatchObject({
        status: 'PARTIALLY_COMPLETED',
        importedRows: 1,
        skippedRows: 1,
      });
      const links: unknown[] = await t.source.query(
        'SELECT 1 FROM vocabulary_sense_categories WHERE category_id = $1',
        [topic.body.data.id],
      );
      expect(links).toHaveLength(0);
      expect((await rowsOf(id))[0]!.findings[0]!.code).toBe(
        'CATEGORY_INACTIVE',
      );
    });

    it('serializes parallel uploads so the per-admin cap cannot be bypassed', async () => {
      const arena = await TestApp.create({
        categories: true,
        env: { IMPORT_MAX_ACTIVE_BATCHES: '3' },
      });
      try {
        const actor = await arena.actor({ role: Role.ADMIN });
        const send = () =>
          arena.post('/admin/vocabulary-imports/uploads', {
            token: actor.token,
            attach: {
              field: 'file',
              buffer: csv([row({ word: `par-${unique()}` })]),
              filename: 'p.csv',
            },
          });
        const results = await Promise.all(Array.from({ length: 8 }, send));
        expect(results.filter((result) => result.status === 201)).toHaveLength(
          3,
        );
        expect(results.filter((result) => result.status === 429)).toHaveLength(
          5,
        );
      } finally {
        await arena.dispose();
      }
    });

    it('rolls everything back on a fatal database failure and marks the batch FAILED', async () => {
      const arena = await TestApp.create({ categories: true });
      try {
        const actor = await arena.actor({ role: Role.ADMIN });
        // A trigger turns one specific example into a genuine mid-transaction DB failure.
        await arena.source.query(
          `CREATE FUNCTION fail_example() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.example_en = 'FORCE_FAIL' THEN RAISE EXCEPTION 'forced failure'; END IF; RETURN NEW; END $$`,
        );
        await arena.source.query(
          `CREATE TRIGGER fail_example_trigger BEFORE INSERT ON vocabulary_examples FOR EACH ROW EXECUTE FUNCTION fail_example()`,
        );
        const words = ['rb-one', 'rb-two', 'rb-three'];
        const upload = await arena.post('/admin/vocabulary-imports/uploads', {
          token: actor.token,
          attach: {
            field: 'file',
            buffer: csv([
              row({ word: words[0] }),
              row({ word: words[1], example_en: 'FORCE_FAIL' }),
              row({ word: words[2] }),
            ]),
            filename: 'rb.csv',
          },
        });
        const id = upload.body.data.importBatchId as string;
        await arena.put(`/admin/vocabulary-imports/${id}/mapping`, {
          token: actor.token,
          body: { mapping: upload.body.data.suggestedColumnMapping },
        });
        const validated = await arena.post(
          `/admin/vocabulary-imports/${id}/validate`,
          { token: actor.token },
        );
        expect(validated.body.data.validation.validRows).toBe(3);
        const failed = await arena.post(
          `/admin/vocabulary-imports/${id}/confirm`,
          { token: actor.token },
        );
        expect(failed.status).toBe(500);
        expect(failed.body.code).toBe('IMPORT_CONFIRMATION_FAILED');
        expect(JSON.stringify(failed.body)).not.toMatch(
          /forced failure|trigger|plpgsql/i,
        );
        const rows: Array<Record<string, string>> = await arena.source.query(
          `SELECT (SELECT count(*) FROM vocabulary_entries) AS entries, (SELECT count(*) FROM vocabulary_senses) AS senses, (SELECT count(*) FROM vocabulary_examples) AS examples, (SELECT count(*) FROM vocabulary_sense_categories) AS links`,
        );
        expect(Object.values(rows[0]!).map(Number)).toEqual([0, 0, 0, 0]);
        const detail = await arena.get(`/admin/vocabulary-imports/${id}`, {
          token: actor.token,
        });
        expect(detail.body.data).toMatchObject({
          status: 'FAILED',
          result: { failedRows: 3, importedRows: 0 },
        });
        const audit = await arena.source
          .getRepository(AuditLog)
          .find({ where: { targetId: id } });
        expect(audit.map((log) => log.action).sort()).toEqual([
          'IMPORT_CONFIRMED',
          'IMPORT_FAILED',
        ]);
        // A failed batch cannot be re-run; the admin must upload again.
        const again = await arena.post(
          `/admin/vocabulary-imports/${id}/confirm`,
          { token: actor.token },
        );
        expect(again.body.code).toBe('IMPORT_BATCH_ALREADY_CONFIRMED');
        // The call-site message override survives the envelope (not the catalog default).
        expect(again.body.message).toBe(
          'Lô nhập dữ liệu đã thất bại. Vui lòng tải tệp lên lại.',
        );
      } finally {
        await arena.dispose();
      }
    });

    it('absorbs a concurrent creation of the same word inside the write window (savepoint fallback)', async () => {
      const arena = await TestApp.create({ categories: true });
      try {
        const actor = await arena.actor({ role: Role.ADMIN });
        // Simulates another transaction winning the race for 'racer' right before our insert.
        await arena.source.query(
          `CREATE FUNCTION race_winner() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF pg_trigger_depth() = 1 AND NEW.normalized_word = 'racer' AND NOT EXISTS (SELECT 1 FROM vocabulary_entries WHERE normalized_word = 'racer') THEN INSERT INTO vocabulary_entries (id, word, normalized_word, status, version) VALUES (gen_random_uuid(), 'racer', 'racer', 'ACTIVE', 1); END IF; RETURN NEW; END $$`,
        );
        await arena.source.query(
          `CREATE TRIGGER race_winner_trigger BEFORE INSERT ON vocabulary_entries FOR EACH ROW EXECUTE FUNCTION race_winner()`,
        );
        const upload = await arena.post('/admin/vocabulary-imports/uploads', {
          token: actor.token,
          attach: {
            field: 'file',
            buffer: csv([
              row({ word: 'steady' }),
              row({ word: 'racer' }),
              row({ word: 'solid', example_en: 'Solid.' }),
            ]),
            filename: 'race.csv',
          },
        });
        const id = upload.body.data.importBatchId as string;
        await arena.put(`/admin/vocabulary-imports/${id}/mapping`, {
          token: actor.token,
          body: { mapping: upload.body.data.suggestedColumnMapping },
        });
        await arena.post(`/admin/vocabulary-imports/${id}/validate`, {
          token: actor.token,
        });
        const response = await arena.post(
          `/admin/vocabulary-imports/${id}/confirm`,
          { token: actor.token },
        );
        expect(response.status, JSON.stringify(response.body)).toBe(200);
        expect(response.body.data).toMatchObject({
          status: 'PARTIALLY_COMPLETED',
          importedRows: 2,
          skippedRows: 1,
          createdEntries: 2,
        });
        const words: Array<{ normalized_word: string }> =
          await arena.source.query(
            'SELECT normalized_word FROM vocabulary_entries ORDER BY normalized_word',
          );
        expect(words.map((item) => item.normalized_word)).toEqual([
          'solid',
          'steady',
        ]);
        const detail = await arena.get(`/admin/vocabulary-imports/${id}/rows`, {
          token: actor.token,
        });
        expect(
          detail.body.data.map(
            (item: { result: { status: string } }) => item.result.status,
          ),
        ).toEqual(['IMPORTED', 'SKIPPED', 'IMPORTED']);
        expect(detail.body.data[1].result.message).toContain('racer');
      } finally {
        await arena.dispose();
      }
    });

    it('handles hostile content as plain text (SQL, HTML, formulas) without side effects', async () => {
      const word = `=HYPERLINK("http://evil.test","x") ${unique()}`;
      const { id } = await prepare(
        csv([
          row({
            word,
            meaning_vi: `'; DROP TABLE vocabulary_entries;--`,
            example_en: '<script>alert(1)</script>',
            example_vi: '=1+1',
          }),
        ]),
      );
      const response = await confirm(id);
      expect(response.body.data.importedRows).toBe(1);
      const found: Array<{ word: string; meaning_vi: string }> =
        await t.source.query(
          `SELECT e.word, s.meaning_vi FROM vocabulary_entries e JOIN vocabulary_senses s ON s.entry_id = e.id WHERE e.word = $1`,
          [word],
        );
      expect(found).toEqual([
        { word, meaning_vi: `'; DROP TABLE vocabulary_entries;--` },
      ]);
    });
  });

  describe('history, rows and error report', () => {
    it('lists the import history with filters, sorting and pagination', async () => {
      const tag = unique();
      const { id } = await prepare(
        csv([row({ word: `h-${tag}` })]),
        `history-${tag}.csv`,
      );
      await confirm(id);
      const xlsxFile = await upload(
        Buffer.from(
          await xlsx({ Vocabulary: table([row({ word: `hx-${tag}` })]) }),
        ),
        `history-${tag}.xlsx`,
      );
      const list = await t.get('/admin/vocabulary-imports', {
        token: admin.token,
        query: {
          search: `history-${tag}`,
          sortBy: 'fileName',
          sortOrder: 'ASC',
        },
      });
      expect(list.status).toBe(200);
      expect(list.body).toMatchObject({ code: 'IMPORTS_FETCHED' });
      expect(
        list.body.data.map((item: { fileName: string }) => item.fileName),
      ).toEqual([`history-${tag}.csv`, `history-${tag}.xlsx`]);
      expect(list.body.data[0]).toMatchObject({
        id,
        fileType: 'CSV',
        status: 'COMPLETED',
        importedRows: 1,
        failedRows: 0,
        skippedRows: 0,
        totalRows: 1,
        creator: { id: admin.id },
      });
      expect(list.body.data[0].creator.fullName).toEqual(expect.any(String));
      expect(list.body.data[0]).toEqual(
        expect.objectContaining({
          createdAt: expect.any(String),
          confirmedAt: expect.any(String),
          completedAt: expect.any(String),
        }),
      );
      expect(list.body.meta.pagination).toMatchObject({ totalItems: 2 });
      const byStatus = await t.get('/admin/vocabulary-imports', {
        token: admin.token,
        query: { search: tag, status: 'UPLOADED' },
      });
      expect(byStatus.body.data.map((item: { id: string }) => item.id)).toEqual(
        [xlsxFile.body.data.importBatchId],
      );
      expect(
        (
          await t.get('/admin/vocabulary-imports', {
            token: admin.token,
            query: { search: tag, fileType: 'xlsx' },
          })
        ).body.data,
      ).toHaveLength(1);
      const future = new Date(Date.now() + 86400_000).toISOString();
      expect(
        (
          await t.get('/admin/vocabulary-imports', {
            token: admin.token,
            query: { search: tag, fromDate: future },
          })
        ).body.data,
      ).toEqual([]);
      expect(
        (
          await t.get('/admin/vocabulary-imports', {
            token: admin.token,
            query: { search: tag, toDate: future },
          })
        ).body.data,
      ).toHaveLength(2);
      expect(
        (
          await t.get('/admin/vocabulary-imports', {
            token: admin.token,
            query: { sortBy: 'bogus' },
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await t.get('/admin/vocabulary-imports', {
            token: admin.token,
            query: { fromDate: 'not-a-date' },
          })
        ).status,
      ).toBe(422);
    });

    it('returns batch details with mapping, validation summary, result and actor', async () => {
      const { id } = await prepare(csv([row({ word: `det-${unique()}` })]));
      await confirm(id);
      const response = await t.get(`/admin/vocabulary-imports/${id}`, {
        token: superAdmin.token,
      });
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        id,
        status: 'COMPLETED',
        creator: { id: admin.id },
        mapping: Object.fromEntries(HEADERS.map((header) => [header, header])),
        validation: { totalRows: 1, validRows: 1, newEntries: 1 },
        result: { importedRows: 1, createdEntries: 1 },
        nextAllowedOperation: null,
      });
      expect(response.body.data.detectedColumns).toEqual(HEADERS);
      expect(JSON.stringify(response.body)).not.toMatch(/file_hash|fileHash/);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${randomUUID()}`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('IMPORT_BATCH_NOT_FOUND');
      expect(
        (
          await t.get('/admin/vocabulary-imports/not-a-uuid', {
            token: admin.token,
          })
        ).status,
      ).toBe(400);
    });

    it('downloads a CSV error report with Vietnamese text and neutralized formulas', async () => {
      const { id } = await prepare(
        csv([
          row({ word: `er-${unique()}`, part_of_speech: '=cmd|nounn' }),
          row({ word: `ok-${unique()}` }),
          row({ word: `er2-${unique()}`, categories: '+SUM(1)' }),
        ]),
      );
      const response = await t
        .get(`/admin/vocabulary-imports/${id}/error-report`, {
          token: admin.token,
        })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/^text\/csv/);
      expect(response.headers['content-disposition']).toBe(
        `attachment; filename="import-${id}-errors.csv"`,
      );
      const body = response.body as Buffer;
      const rows = parseCsv(body, {
        maxRows: 100,
        maxColumns: 20,
        maxCellLength: 5000,
      });
      expect(rows[0]!.cells).toEqual([
        'row_number',
        'word',
        'field',
        'original_value',
        'error_code',
        'error_message',
        'suggested_correction',
      ]);
      expect(rows).toHaveLength(3);
      expect(rows[1]!.cells[2]).toBe('part_of_speech');
      expect(rows[1]!.cells[3]).toBe("'=cmd|nounn");
      expect(rows[1]!.cells[4]).toBe('INVALID_PART_OF_SPEECH');
      expect(rows[1]!.cells[5]).toContain('không hợp lệ');
      expect(rows[2]!.cells[3]).toBe("'+SUM(1)");
      expect(rows[2]!.cells[5]).toContain('chưa tồn tại');
      for (const line of rows.slice(1))
        for (const cell of line.cells) expect(cell).not.toMatch(/^[=+\-@]/);
    });

    it('downloads an XLSX error report whose cells are literal strings, not formulas', async () => {
      const { id } = await prepare(
        csv([row({ word: `xe-${unique()}`, part_of_speech: '=nounn' })]),
      );
      const response = await t
        .get(`/admin/vocabulary-imports/${id}/error-report`, {
          token: admin.token,
          query: { format: 'xlsx' },
        })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(response.body as never);
      const sheet = workbook.worksheets[0]!;
      const cell = sheet.getCell('D2');
      expect(typeof cell.value).toBe('string');
      expect(cell.value).toBe('=nounn');
      expect(cell.type).toBe(ExcelJS.ValueType.String);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${id}/error-report`, {
            token: admin.token,
            query: { format: 'pdf' },
          })
        ).status,
      ).toBe(422);
    });

    it('includes skip reasons of the confirmation step in the report', async () => {
      const word = `skip-${unique()}`;
      const entry = await t.post('/admin/vocabulary', {
        token: admin.token,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/a/',
              meaningVi: 'a',
              examples: [{ exampleEn: 'A.', exampleVi: 'A.' }],
            },
          ],
        },
      });
      const { id } = await prepare(
        csv([row({ word, meaning_vi: 'b' }), row({ word: `go-${unique()}` })]),
      );
      await t.delete(`/admin/vocabulary/${entry.body.data.id}`, {
        token: admin.token,
      });
      await confirm(id);
      const response = await t
        .get(`/admin/vocabulary-imports/${id}/error-report`, {
          token: admin.token,
        })
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      const text = (response.body as Buffer).toString('utf8');
      expect(text).toContain('ARCHIVED_ENTRY');
    });
  });

  describe('expiry, ownership and maintenance', () => {
    it('rejects every step of an expired batch and records the EXPIRED status', async () => {
      const uploaded = await upload(
        csv([row({ word: `exp-${unique()}` })]),
        'exp.csv',
      );
      const id = uploaded.body.data.importBatchId as string;
      await t.source.query(
        `UPDATE vocabulary_import_batches SET expires_at = now() - interval '1 minute' WHERE id = $1`,
        [id],
      );
      const mapping = await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
        token: admin.token,
        body: { mapping: uploaded.body.data.suggestedColumnMapping },
      });
      expect(mapping.status).toBe(409);
      expect(mapping.body.code).toBe('IMPORT_BATCH_EXPIRED');
      expect(
        (await t.get(`/admin/vocabulary-imports/${id}`, { token: admin.token }))
          .body.data.status,
      ).toBe('EXPIRED');
      expect(
        (
          await t.post(`/admin/vocabulary-imports/${id}/validate`, {
            token: admin.token,
          })
        ).body.code,
      ).toBe('IMPORT_BATCH_EXPIRED');
      expect((await confirm(id)).body.code).toBe('IMPORT_BATCH_EXPIRED');
      // An expired VALIDATED batch cannot be confirmed either.
      const { id: validated } = await prepare(
        csv([row({ word: `exp2-${unique()}` })]),
      );
      await t.source.query(
        `UPDATE vocabulary_import_batches SET expires_at = now() - interval '1 second' WHERE id = $1`,
        [validated],
      );
      const before = await counts();
      const response = await confirm(validated);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('IMPORT_BATCH_EXPIRED');
      expect(await counts()).toEqual(before);
    });

    it('lets only the creator or a SUPER_ADMIN operate on a batch; other admins can read', async () => {
      const intruder = await t.actor({ role: Role.ADMIN });
      const uploaded = await upload(
        csv([row({ word: `own-${unique()}` })]),
        'own.csv',
      );
      const id = uploaded.body.data.importBatchId as string;
      const mapping = uploaded.body.data.suggestedColumnMapping;
      // Requests are created one at a time: supertest closes its ephemeral server per request.
      const attempts = [
        () =>
          t.put(`/admin/vocabulary-imports/${id}/mapping`, {
            token: intruder.token,
            body: { mapping },
          }),
        () =>
          t.post(`/admin/vocabulary-imports/${id}/validate`, {
            token: intruder.token,
          }),
        () => confirm(id, intruder.token),
      ];
      for (const attempt of attempts)
        expect((await attempt()).status).toBe(403);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${id}`, {
            token: intruder.token,
          })
        ).status,
      ).toBe(200);
      expect(
        (await t.get('/admin/vocabulary-imports', { token: intruder.token }))
          .status,
      ).toBe(200);
      const byRoot = await t.put(`/admin/vocabulary-imports/${id}/mapping`, {
        token: superAdmin.token,
        body: { mapping },
      });
      expect(byRoot.status).toBe(200);
    });

    it('protects every import endpoint from anonymous callers', async () => {
      const id = randomUUID();
      for (const response of await Promise.all([
        t.get('/admin/vocabulary-imports'),
        t.get(`/admin/vocabulary-imports/${id}`),
        t.get(`/admin/vocabulary-imports/${id}/rows`),
        t.get(`/admin/vocabulary-imports/${id}/preview`),
        t.get(`/admin/vocabulary-imports/${id}/error-report`),
        t.put(`/admin/vocabulary-imports/${id}/mapping`, { body: {} }),
        t.post(`/admin/vocabulary-imports/${id}/validate`),
        t.post(`/admin/vocabulary-imports/${id}/confirm`),
      ]))
        expect(response.status).toBe(401);
    });

    it('maintenance expires stale batches, recovers stuck imports and purges old staging rows only', async () => {
      const maintenance = t.app.get(ImportMaintenanceService);
      const stale = await upload(
        csv([row({ word: `st-${unique()}` })]),
        'stale.csv',
      );
      const staleId = stale.body.data.importBatchId as string;
      await t.source.query(
        `UPDATE vocabulary_import_batches SET expires_at = now() - interval '3 days' WHERE id = $1`,
        [staleId],
      );
      const { id: doneId } = await prepare(
        csv([row({ word: `done-${unique()}` })]),
      );
      await confirm(doneId);
      const { id: stuckId } = await prepare(
        csv([row({ word: `stuck-${unique()}` })]),
      );
      await t.source.query(
        `UPDATE vocabulary_import_batches SET status = 'IMPORTING', started_at = now() - interval '1 hour' WHERE id = $1`,
        [stuckId],
      );
      await t.source.query(
        `UPDATE vocabulary_import_batches SET completed_at = now() - interval '200 days' WHERE id = $1`,
        [doneId],
      );
      const summary = await maintenance.run();
      expect(summary.expired).toBeGreaterThanOrEqual(1);
      expect(summary.recovered).toBe(1);
      expect(summary.purgedRows).toBeGreaterThanOrEqual(2);
      expect(
        (
          await t.get(`/admin/vocabulary-imports/${staleId}`, {
            token: admin.token,
          })
        ).body.data.status,
      ).toBe('EXPIRED');
      const stuck = await t.get(`/admin/vocabulary-imports/${stuckId}`, {
        token: admin.token,
      });
      expect(stuck.body.data).toMatchObject({
        status: 'FAILED',
        result: { importedRows: 0 },
      });
      // Completed batch keeps its summary even after its detailed rows are purged.
      const done = await t.get(`/admin/vocabulary-imports/${doneId}`, {
        token: admin.token,
      });
      expect(done.body.data).toMatchObject({
        status: 'COMPLETED',
        importedRows: 1,
      });
      expect(await rowsOf(doneId)).toEqual([]);
      expect((await maintenance.run()).purgedRows).toBe(0);
    });
  });

  describe('performance at the configured limits', () => {
    it('imports the maximum 2,000 rows in bounded time and rejects 2,001', async () => {
      const arena = await TestApp.create({ categories: true });
      try {
        const actor = await arena.actor({ role: Role.ADMIN });
        const tag = unique();
        const rows = Array.from({ length: 2000 }, (_, index) =>
          row({
            word: `perf-${tag}-${index}`,
            meaning_vi: `nghĩa ${index}`,
            example_en: `Example ${index}.`,
            example_vi: `Ví dụ ${index}.`,
          }),
        );
        const buffer = csv(rows);
        const started = performance.now();
        const upload = await arena.post('/admin/vocabulary-imports/uploads', {
          token: actor.token,
          attach: { field: 'file', buffer, filename: 'perf.csv' },
        });
        expect(upload.status, JSON.stringify(upload.body)).toBe(201);
        const id = upload.body.data.importBatchId as string;
        await arena.put(`/admin/vocabulary-imports/${id}/mapping`, {
          token: actor.token,
          body: { mapping: upload.body.data.suggestedColumnMapping },
        });
        const validated = await arena.post(
          `/admin/vocabulary-imports/${id}/validate`,
          { token: actor.token },
        );
        expect(validated.body.data.validation).toMatchObject({
          totalRows: 2000,
          validRows: 2000,
          newEntries: 2000,
        });
        const validatedAt = performance.now();
        const confirmed = await arena.post(
          `/admin/vocabulary-imports/${id}/confirm`,
          { token: actor.token },
        );
        const finished = performance.now();
        expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
        expect(confirmed.body.data).toMatchObject({
          status: 'COMPLETED',
          importedRows: 2000,
          createdEntries: 2000,
          createdSenses: 2000,
          createdExamples: 2000,
        });
        // Informational timings (not a throughput promise); generous bound guards against N+1 regressions.
        process.stdout.write(
          `[perf] upload+map+validate ${Math.round(validatedAt - started)}ms, confirm ${Math.round(finished - validatedAt)}ms for 2000 rows\n`,
        );
        expect(finished - started).toBeLessThan(60_000);
        const over = await arena.post('/admin/vocabulary-imports/uploads', {
          token: actor.token,
          attach: {
            field: 'file',
            buffer: csv([...rows, row({ word: 'one-more' })]),
            filename: 'over.csv',
          },
        });
        expect(over.status).toBe(422);
        expect(over.body.code).toBe('IMPORT_ROW_LIMIT_EXCEEDED');
      } finally {
        await arena.dispose();
      }
    }, 180_000);

    it('handles an invalid-heavy and a duplicate-heavy file without per-row round trips', async () => {
      const tag = unique();
      const invalid = await prepare(
        csv(
          Array.from({ length: 300 }, (_, index) =>
            row({ word: `iv-${tag}-${index}`, part_of_speech: 'bogus' }),
          ),
        ),
      );
      expect(invalid.validation).toMatchObject({
        totalRows: 300,
        invalidRows: 300,
        validRows: 0,
      });
      expect((await confirm(invalid.id)).body.code).toBe('IMPORT_INVALID_ROW');
      const dupWord = `dh-${tag}`;
      const duplicates = await prepare(
        csv(Array.from({ length: 300 }, () => row({ word: dupWord }))),
      );
      expect(duplicates.validation).toMatchObject({
        totalRows: 300,
        validRows: 1,
        duplicateRows: 299,
        newEntries: 1,
        newExamples: 1,
      });
    });
  });
});
