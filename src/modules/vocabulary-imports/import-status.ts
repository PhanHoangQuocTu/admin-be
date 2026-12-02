import { ImportBatchStatus } from '../../database/entities/enums.js';

/** Events that may move a batch; clients can never set a status directly (spec §22.4). */
export type ImportEvent =
  | 'MAP'
  | 'VALIDATE'
  | 'START_IMPORT'
  | 'COMPLETE'
  | 'COMPLETE_PARTIAL'
  | 'FAIL'
  | 'EXPIRE';

const S = ImportBatchStatus;

const TRANSITIONS: Record<
  ImportEvent,
  Partial<Record<ImportBatchStatus, ImportBatchStatus>>
> = {
  // Re-mapping is allowed until the import starts; it invalidates earlier validation.
  MAP: {
    [S.UPLOADED]: S.MAPPED,
    [S.MAPPED]: S.MAPPED,
    [S.VALIDATED]: S.MAPPED,
  },
  // Re-validation is allowed while nothing has been imported.
  VALIDATE: { [S.MAPPED]: S.VALIDATED, [S.VALIDATED]: S.VALIDATED },
  START_IMPORT: { [S.VALIDATED]: S.IMPORTING },
  COMPLETE: { [S.IMPORTING]: S.COMPLETED },
  COMPLETE_PARTIAL: { [S.IMPORTING]: S.PARTIALLY_COMPLETED },
  FAIL: { [S.IMPORTING]: S.FAILED },
  EXPIRE: {
    [S.UPLOADED]: S.EXPIRED,
    [S.MAPPED]: S.EXPIRED,
    [S.VALIDATED]: S.EXPIRED,
  },
};

export const TERMINAL_STATUSES: readonly ImportBatchStatus[] = [
  S.COMPLETED,
  S.PARTIALLY_COMPLETED,
  S.FAILED,
  S.EXPIRED,
];

/** Statuses that count against the per-administrator concurrency limit. */
export const ACTIVE_STATUSES: readonly ImportBatchStatus[] = [
  S.UPLOADED,
  S.MAPPED,
  S.VALIDATED,
  S.IMPORTING,
];

export const isTerminal = (status: ImportBatchStatus): boolean =>
  TERMINAL_STATUSES.includes(status);

/** Next status for an event, or null when the transition is illegal. */
export function nextStatus(
  from: ImportBatchStatus,
  event: ImportEvent,
): ImportBatchStatus | null {
  return TRANSITIONS[event][from] ?? null;
}

/** Hint for clients: the operation that makes sense next (spec §24.5). */
export function nextAllowedOperation(status: ImportBatchStatus): string | null {
  switch (status) {
    case S.UPLOADED:
      return 'MAPPING';
    case S.MAPPED:
      return 'VALIDATE';
    case S.VALIDATED:
      return 'CONFIRM';
    default:
      return null;
  }
}
