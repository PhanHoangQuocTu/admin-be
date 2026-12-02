/**
 * ZIP/OOXML pre-flight (spec §23.3). Declared sizes in the central directory are attacker
 * controlled, so after the cheap declared-size checks every entry is inflated ONCE with a hard
 * `maxOutputLength` equal to its declared size: a stream that expands beyond what it claims is
 * rejected before any spreadsheet parser (which would inflate it unbounded) sees the file.
 */
import { inflateRawSync } from 'node:zlib';

export class ZipGuardError extends Error {
  constructor(
    readonly reason:
      | 'NOT_ZIP'
      | 'TRUNCATED'
      | 'TOO_MANY_ENTRIES'
      | 'TOO_LARGE_UNCOMPRESSED'
      | 'SUSPICIOUS_RATIO'
      | 'UNSAFE_ENTRY_NAME'
      | 'ENCRYPTED'
      | 'ZIP64_UNSUPPORTED'
      | 'UNSUPPORTED_METHOD'
      | 'SIZE_MISMATCH',
  ) {
    super(reason);
  }
}

export interface ZipLimits {
  maxEntries: number;
  maxUncompressedBytes: number;
  /** Maximum uncompressed:compressed ratio for any single entry. */
  maxRatio: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 200,
  maxUncompressedBytes: 40 * 1024 * 1024,
  maxRatio: 200,
};

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;

export const hasZipMagic = (buffer: Buffer): boolean =>
  buffer.length >= 4 && buffer.readUInt32LE(0) === 0x04034b50;

export function inspectZip(
  buffer: Buffer,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): {
  entries: string[];
  uncompressedBytes: number;
} {
  if (!hasZipMagic(buffer)) throw new ZipGuardError('NOT_ZIP');
  // The end-of-central-directory record sits in the last 64 KiB + 22 bytes.
  const searchStart = Math.max(0, buffer.length - (0xffff + 22));
  let eocd = -1;
  for (let index = buffer.length - 22; index >= searchStart; index -= 1)
    if (buffer.readUInt32LE(index) === EOCD_SIGNATURE) {
      eocd = index;
      break;
    }
  if (eocd < 0) throw new ZipGuardError('TRUNCATED');
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (
    totalEntries === 0xffff ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff
  )
    throw new ZipGuardError('ZIP64_UNSUPPORTED');
  if (totalEntries > limits.maxEntries)
    throw new ZipGuardError('TOO_MANY_ENTRIES');
  if (centralOffset + centralSize > buffer.length)
    throw new ZipGuardError('TRUNCATED');

  const entries: string[] = [];
  const located: Array<{
    method: number;
    compressed: number;
    uncompressed: number;
    offset: number;
  }> = [];
  let uncompressedBytes = 0;
  let cursor = centralOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    if (
      cursor + 46 > buffer.length ||
      buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE
    )
      throw new ZipGuardError('TRUNCATED');
    const flags = buffer.readUInt16LE(cursor + 8);
    const compressed = buffer.readUInt32LE(cursor + 20);
    const uncompressed = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    if ((flags & 0x1) !== 0) throw new ZipGuardError('ENCRYPTED');
    if (compressed === 0xffffffff || uncompressed === 0xffffffff)
      throw new ZipGuardError('ZIP64_UNSUPPORTED');
    // No path traversal or absolute paths inside the archive.
    if (
      name.startsWith('/') ||
      name.includes('..') ||
      name.includes('\\') ||
      name.includes('\0')
    )
      throw new ZipGuardError('UNSAFE_ENTRY_NAME');
    if (
      uncompressed > 0 &&
      uncompressed / Math.max(compressed, 1) > limits.maxRatio
    )
      throw new ZipGuardError('SUSPICIOUS_RATIO');
    uncompressedBytes += uncompressed;
    if (uncompressedBytes > limits.maxUncompressedBytes)
      throw new ZipGuardError('TOO_LARGE_UNCOMPRESSED');
    entries.push(name);
    located.push({
      method: buffer.readUInt16LE(cursor + 10),
      compressed,
      uncompressed,
      offset: buffer.readUInt32LE(cursor + 42),
    });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  verifyInflation(buffer, located);
  return { entries, uncompressedBytes };
}

/** Inflates every entry with a cap equal to the declared size; lying headers are rejected. */
function verifyInflation(
  buffer: Buffer,
  located: ReadonlyArray<{
    method: number;
    compressed: number;
    uncompressed: number;
    offset: number;
  }>,
): void {
  for (const entry of located) {
    if (
      entry.offset + 30 > buffer.length ||
      buffer.readUInt32LE(entry.offset) !== 0x04034b50
    )
      throw new ZipGuardError('TRUNCATED');
    const start =
      entry.offset +
      30 +
      buffer.readUInt16LE(entry.offset + 26) +
      buffer.readUInt16LE(entry.offset + 28);
    const data = buffer.subarray(start, start + entry.compressed);
    if (entry.method === 0) {
      if (entry.compressed !== entry.uncompressed)
        throw new ZipGuardError('SIZE_MISMATCH');
      continue;
    }
    if (entry.method !== 8) throw new ZipGuardError('UNSUPPORTED_METHOD');
    let actual: number;
    try {
      actual = inflateRawSync(data, {
        maxOutputLength: entry.uncompressed + 1,
      }).length;
    } catch {
      // Output exceeded the declared size (or the stream is corrupt).
      throw new ZipGuardError('SIZE_MISMATCH');
    }
    if (actual !== entry.uncompressed) throw new ZipGuardError('SIZE_MISMATCH');
  }
}
