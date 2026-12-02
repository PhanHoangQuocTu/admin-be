/** Stable machine-readable enums shared by entities, DTOs and migrations CHECK constraints. */

export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  LEARNER = 'LEARNER',
}

/** Lifecycle shared by users, vocabulary entries and categories. */
export enum RecordStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum PartOfSpeech {
  NOUN = 'NOUN',
  VERB = 'VERB',
  ADJECTIVE = 'ADJECTIVE',
  ADVERB = 'ADVERB',
  PRONOUN = 'PRONOUN',
  PREPOSITION = 'PREPOSITION',
  CONJUNCTION = 'CONJUNCTION',
  INTERJECTION = 'INTERJECTION',
  DETERMINER = 'DETERMINER',
  AUXILIARY_VERB = 'AUXILIARY_VERB',
  OTHER = 'OTHER',
}

export const PART_OF_SPEECH_LABELS: Record<PartOfSpeech, string> = {
  [PartOfSpeech.NOUN]: 'Danh từ',
  [PartOfSpeech.VERB]: 'Động từ',
  [PartOfSpeech.ADJECTIVE]: 'Tính từ',
  [PartOfSpeech.ADVERB]: 'Trạng từ',
  [PartOfSpeech.PRONOUN]: 'Đại từ',
  [PartOfSpeech.PREPOSITION]: 'Giới từ',
  [PartOfSpeech.CONJUNCTION]: 'Liên từ',
  [PartOfSpeech.INTERJECTION]: 'Thán từ',
  [PartOfSpeech.DETERMINER]: 'Từ hạn định',
  [PartOfSpeech.AUXILIARY_VERB]: 'Trợ động từ',
  [PartOfSpeech.OTHER]: 'Khác',
};

export enum CefrLevel {
  PRE_A1 = 'PRE_A1',
  A1 = 'A1',
  A2 = 'A2',
  B1 = 'B1',
  B2 = 'B2',
  C1 = 'C1',
  C2 = 'C2',
}

export enum ImportBatchStatus {
  UPLOADED = 'UPLOADED',
  MAPPED = 'MAPPED',
  VALIDATED = 'VALIDATED',
  IMPORTING = 'IMPORTING',
  COMPLETED = 'COMPLETED',
  PARTIALLY_COMPLETED = 'PARTIALLY_COMPLETED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
}

export enum ImportFileType {
  CSV = 'CSV',
  XLSX = 'XLSX',
}

export enum ImportRowStatus {
  PENDING = 'PENDING',
  VALID = 'VALID',
  INVALID = 'INVALID',
  DUPLICATE = 'DUPLICATE',
  WARNING = 'WARNING',
  CONFLICT = 'CONFLICT',
}

export enum ImportRowResult {
  IMPORTED = 'IMPORTED',
  SKIPPED = 'SKIPPED',
  FAILED = 'FAILED',
}

export const enumValues = <T extends Record<string, string>>(
  value: T,
): T[keyof T][] => Object.values(value) as T[keyof T][];

/** `'A','B'` list for CHECK constraints; values are code constants, never user input. */
export const sqlList = (value: Record<string, string>): string =>
  Object.values(value)
    .map((item) => `'${item}'`)
    .join(', ');
