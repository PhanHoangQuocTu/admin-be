import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import {
  ImportBatchStatus,
  ImportFileType,
  ImportRowResult,
  ImportRowStatus,
} from './enums.js';

export interface ImportFinding {
  rowNumber?: number;
  field: string;
  code: string;
  message: string;
  originalValue?: string | null;
  suggestedValue?: string | null;
}

export type ImportMapping = Record<string, string | null>;

/** Staging batch + durable history summary; binary uploads are never retained. */
@Entity('vocabulary_import_batches')
@Index('vocabulary_import_batches_status_idx', ['status'])
@Index('vocabulary_import_batches_created_at_idx', ['createdAt'])
@Index('vocabulary_import_batches_created_by_idx', ['createdBy'])
@Index('vocabulary_import_batches_expires_at_idx', ['expiresAt'])
export class VocabularyImportBatch {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName!: string;
  @Column({ name: 'file_type', type: 'varchar', length: 10 })
  fileType!: ImportFileType;
  @Column({ name: 'file_size', type: 'integer' }) fileSize!: number;
  @Column({ name: 'file_hash', type: 'varchar', length: 64 }) fileHash!: string;
  @Column({ type: 'varchar', length: 24, default: ImportBatchStatus.UPLOADED })
  status!: ImportBatchStatus;
  @Column({ name: 'sheet_name', type: 'varchar', length: 255, nullable: true })
  sheetName!: string | null;
  @Column({ name: 'detected_columns', type: 'jsonb', default: () => "'[]'" })
  detectedColumns!: string[];
  @Column({ name: 'suggested_mapping', type: 'jsonb', default: () => "'{}'" })
  suggestedMapping!: ImportMapping;
  @Column({ type: 'jsonb', nullable: true }) mapping!: ImportMapping | null;
  @Column({ name: 'total_rows', type: 'integer', default: 0 })
  totalRows!: number;
  @Column({ name: 'validation_summary', type: 'jsonb', nullable: true })
  validationSummary!: object | null;
  @Column({ type: 'jsonb', nullable: true })
  result!: object | null;
  @Column({ name: 'created_by', type: 'uuid' }) createdBy!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt!: Date;
  @Column({ name: 'validated_at', type: 'timestamptz', nullable: true })
  validatedAt!: Date | null;
  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt!: Date | null;
  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt!: Date | null;
  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;
}

@Entity('vocabulary_import_rows')
@Unique('vocabulary_import_rows_batch_row_unique', ['batchId', 'rowNumber'])
@Index('vocabulary_import_rows_batch_status_idx', ['batchId', 'status'])
@Index('vocabulary_import_rows_batch_word_idx', ['batchId', 'word'])
export class VocabularyImportRow {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'batch_id', type: 'uuid' }) batchId!: string;
  @Column({ name: 'row_number', type: 'integer' }) rowNumber!: number;
  /** Source cells keyed by the original header (already neutralized to plain text). */
  @Column({ type: 'jsonb' }) raw!: Record<string, string>;
  @Column({ type: 'varchar', length: 255, nullable: true }) word!:
    string | null;
  @Column({ type: 'varchar', length: 12, default: ImportRowStatus.PENDING })
  status!: ImportRowStatus;
  @Column({ type: 'jsonb', default: () => "'[]'" }) findings!: ImportFinding[];
  /** Validated, normalized projection used for grouping and confirmation. */
  @Column({ type: 'jsonb', nullable: true })
  normalized!: Record<string, unknown> | null;
  @Column({
    name: 'result_status',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  resultStatus!: ImportRowResult | null;
  @Column({ name: 'result_message', type: 'text', nullable: true })
  resultMessage!: string | null;
  @Column({ name: 'result_entry_id', type: 'uuid', nullable: true })
  resultEntryId!: string | null;
  @Column({ name: 'result_sense_id', type: 'uuid', nullable: true })
  resultSenseId!: string | null;
  @Column({ name: 'result_example_id', type: 'uuid', nullable: true })
  resultExampleId!: string | null;
}
