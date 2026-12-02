import ExcelJS from 'exceljs';
import { ZipGuardError, hasZipMagic, inspectZip } from './zip-guard.js';

/** Builds a minimal ZIP with stored (uncompressed) entries and a chosen central-directory record. */
function craftZip(
  entries: Array<{
    name: string;
    compressed: number;
    uncompressed: number;
    flags?: number;
  }>,
): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(entry.name.length, 26);
    name.copy(local, 30);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(entry.flags ?? 0, 8);
    central.writeUInt32LE(entry.compressed, 20);
    central.writeUInt32LE(entry.uncompressed, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralBuffer = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuffer, eocd]);
}

describe('ZIP/OOXML pre-flight guard (no decompression)', () => {
  it('accepts a real workbook and lists its parts', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Vocabulary').addRow(['word']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    expect(hasZipMagic(buffer)).toBe(true);
    const report = inspectZip(buffer);
    expect(report.entries).toEqual(
      expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml']),
    );
    expect(report.uncompressedBytes).toBeGreaterThan(0);
  });

  it('rejects non-ZIP data and truncated archives', () => {
    expect(hasZipMagic(Buffer.from('not a zip'))).toBe(false);
    expect(() => inspectZip(Buffer.from('plain text'))).toThrow(ZipGuardError);
    const valid = craftZip([
      { name: 'a.xml', compressed: 10, uncompressed: 10 },
    ]);
    expect(() => inspectZip(valid.subarray(0, valid.length - 10))).toThrow(
      /TRUNCATED/,
    );
  });

  it('rejects a decompression bomb by compression ratio without inflating anything', () => {
    const bomb = craftZip([
      {
        name: 'xl/worksheets/sheet1.xml',
        compressed: 1000,
        uncompressed: 900_000_000,
      },
    ]);
    expect(() => inspectZip(bomb)).toThrow(
      /SUSPICIOUS_RATIO|TOO_LARGE_UNCOMPRESSED/,
    );
  });

  it('rejects a huge total uncompressed size even with a modest ratio', () => {
    const entries = Array.from({ length: 5 }, (_, index) => ({
      name: `part${index}.xml`,
      compressed: 20_000_000,
      uncompressed: 25_000_000,
    }));
    expect(() => inspectZip(craftZip(entries))).toThrow(
      /TOO_LARGE_UNCOMPRESSED/,
    );
  });

  it('rejects too many entries', () => {
    const entries = Array.from({ length: 300 }, (_, index) => ({
      name: `p${index}.xml`,
      compressed: 1,
      uncompressed: 1,
    }));
    expect(() => inspectZip(craftZip(entries))).toThrow(/TOO_MANY_ENTRIES/);
  });

  it.each(['../evil.xml', '/etc/passwd', 'a\\b.xml'])(
    'rejects unsafe entry name %s',
    (name) => {
      expect(() =>
        inspectZip(craftZip([{ name, compressed: 1, uncompressed: 1 }])),
      ).toThrow(/UNSAFE_ENTRY_NAME/);
    },
  );

  it('rejects encrypted (password-protected) entries', () => {
    expect(() =>
      inspectZip(
        craftZip([{ name: 'a.xml', compressed: 1, uncompressed: 1, flags: 1 }]),
      ),
    ).toThrow(/ENCRYPTED/);
  });
});

describe('ZIP guard: lying central directory', () => {
  it('rejects a real workbook whose declared size is smaller than what actually inflates', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook
      .addWorksheet('Vocabulary')
      .addRows(
        Array.from({ length: 200 }, (_, index) => [
          `word-${index}`,
          'x'.repeat(200),
        ]),
      );
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    expect(() => inspectZip(buffer)).not.toThrow();
    const forged = Buffer.from(buffer);
    const eocd = forged.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let cursor = forged.readUInt32LE(eocd + 16);
    // Shrink the declared uncompressed size of every deflated entry to 100 bytes.
    for (let index = 0; index < forged.readUInt16LE(eocd + 10); index += 1) {
      if (forged.readUInt16LE(cursor + 10) === 8)
        forged.writeUInt32LE(100, cursor + 24);
      cursor +=
        46 +
        forged.readUInt16LE(cursor + 28) +
        forged.readUInt16LE(cursor + 30) +
        forged.readUInt16LE(cursor + 32);
    }
    expect(() => inspectZip(forged)).toThrow(/SIZE_MISMATCH|SUSPICIOUS_RATIO/);
  });
});
