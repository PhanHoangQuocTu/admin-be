import { isISO8601, isUUID } from 'class-validator';
import { AppException, fieldError } from '../../common/http/app-exception.js';

export const invalidAuditFilter = (field: string, message: string) =>
  new AppException('VALIDATION_FAILED', {
    errors: [fieldError(field, 'INVALID_VALUE', message)],
  });

/** Keep PostgreSQL's last three fractional digits when comparing offset timestamps. */
export function epochMicros(timestamp: string): bigint {
  const fraction = /\.(\d+)/.exec(timestamp)?.[1] ?? '';
  return (
    BigInt(Date.parse(timestamp)) * 1000n +
    BigInt(fraction.padEnd(6, '0').slice(3))
  );
}

export function encodeAuditCursor(row: {
  createdAt: string;
  id: string;
}): string {
  return Buffer.from(`${row.createdAt}|${row.id}`).toString('base64url');
}

export function decodeAuditCursor(cursor: string): {
  createdAt: string;
  id: string;
} {
  const data = Buffer.from(cursor, 'base64url');
  const [createdAt, id, ...rest] = data.toString('utf8').split('|');
  if (
    data.toString('base64url') !== cursor ||
    !createdAt ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{6}Z$/.test(
      createdAt,
    ) ||
    createdAt.startsWith('0000') ||
    !isISO8601(createdAt, { strict: true }) ||
    !id ||
    !isUUID(id) ||
    rest.length
  )
    throw invalidAuditFilter('cursor', 'Con trỏ phân trang không hợp lệ.');
  return { createdAt, id };
}
