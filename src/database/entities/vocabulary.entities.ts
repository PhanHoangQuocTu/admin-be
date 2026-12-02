import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { CefrLevel, PartOfSpeech, RecordStatus } from './enums.js';

/** Topic a Sense can belong to; never a grammatical type. */
@Entity('vocabulary_categories')
@Unique('vocabulary_categories_slug_unique', ['slug'])
@Unique('vocabulary_categories_normalized_name_unique', ['normalizedName'])
@Index('vocabulary_categories_status_idx', ['status'])
@Index('vocabulary_categories_sort_order_idx', ['sortOrder'])
@Check(
  'vocabulary_categories_status_valid',
  "status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')",
)
@Check('vocabulary_categories_sort_order_valid', 'sort_order >= 0')
export class VocabularyCategory {
  @PrimaryColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 100 }) name!: string;
  @Column({ name: 'normalized_name', type: 'varchar', length: 100 })
  normalizedName!: string;
  @Column({ type: 'varchar', length: 120 }) slug!: string;
  @Column({ type: 'text', nullable: true }) description!: string | null;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE })
  status!: RecordStatus;
  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder!: number;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null;
}

@Entity('vocabulary_entries')
@Unique('vocabulary_entries_normalized_word_unique', ['normalizedWord'])
@Index('vocabulary_entries_status_idx', ['status'])
@Index('vocabulary_entries_updated_at_idx', ['updatedAt'])
@Check(
  'vocabulary_entries_status_valid',
  "status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')",
)
@Check('vocabulary_entries_version_valid', 'version >= 1')
export class VocabularyEntry {
  @PrimaryColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 255 }) word!: string;
  @Column({ name: 'normalized_word', type: 'varchar', length: 255 })
  normalizedWord!: string;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE })
  status!: RecordStatus;
  /** Optimistic-concurrency counter; incremented explicitly inside the write transaction. */
  @Column({ type: 'integer', default: 1 }) version!: number;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null;
  @Column({ name: 'archived_by', type: 'uuid', nullable: true })
  archivedBy!: string | null;
  @OneToMany(() => VocabularySense, (sense) => sense.entry)
  senses?: VocabularySense[];
}

/** One meaning + grammatical usage of an Entry; IPA lives here, not on the Entry. */
@Entity('vocabulary_senses')
@Index('vocabulary_senses_entry_idx', ['entryId'])
@Index('vocabulary_senses_part_of_speech_idx', ['partOfSpeech'])
@Index('vocabulary_senses_cefr_level_idx', ['cefrLevel'])
// vocabulary_senses_identity_unique (partial, md5 expression) and the hash index
// vocabulary_senses_normalized_meaning_idx live in the migration: expression/hash indexes
// cannot be declared here.
@Check('vocabulary_senses_sort_order_valid', 'sort_order >= 0')
export class VocabularySense {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'entry_id', type: 'uuid' }) entryId!: string;
  @ManyToOne(() => VocabularyEntry, (entry) => entry.senses, {
    onDelete: 'RESTRICT',
    nullable: false,
  })
  @JoinColumn({
    name: 'entry_id',
    foreignKeyConstraintName: 'vocabulary_senses_entry_id_fkey',
  })
  entry?: VocabularyEntry;
  @Column({ name: 'part_of_speech', type: 'varchar', length: 20 })
  partOfSpeech!: PartOfSpeech;
  @Column({ name: 'ipa_us', type: 'varchar', length: 255 }) ipaUS!: string;
  @Column({ name: 'ipa_uk', type: 'varchar', length: 255, nullable: true })
  ipaUK!: string | null;
  @Column({ name: 'meaning_vi', type: 'varchar', length: 1000 })
  meaningVi!: string;
  @Column({ name: 'normalized_meaning_vi', type: 'varchar', length: 1000 })
  normalizedMeaningVi!: string;
  @Column({ name: 'cefr_level', type: 'varchar', length: 10, nullable: true })
  cefrLevel!: CefrLevel | null;
  @Column({ name: 'usage_note', type: 'text', nullable: true })
  usageNote!: string | null;
  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder!: number;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  /** Soft removal keeps stable IDs available for future lessons/quizzes. */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null;
  @OneToMany(() => VocabularyExample, (example) => example.sense)
  examples?: VocabularyExample[];
}

@Entity('vocabulary_examples')
@Index('vocabulary_examples_sense_idx', ['senseId'])
// vocabulary_examples_identity_unique (partial, md5 expressions) lives in the migration.
@Check('vocabulary_examples_sort_order_valid', 'sort_order >= 0')
export class VocabularyExample {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'sense_id', type: 'uuid' }) senseId!: string;
  @ManyToOne(() => VocabularySense, (sense) => sense.examples, {
    onDelete: 'RESTRICT',
    nullable: false,
  })
  @JoinColumn({
    name: 'sense_id',
    foreignKeyConstraintName: 'vocabulary_examples_sense_id_fkey',
  })
  sense?: VocabularySense;
  @Column({ name: 'example_en', type: 'varchar', length: 2000 })
  exampleEn!: string;
  @Column({ name: 'example_vi', type: 'varchar', length: 2000 })
  exampleVi!: string;
  @Column({ name: 'normalized_example_en', type: 'varchar', length: 2000 })
  normalizedExampleEn!: string;
  @Column({ name: 'normalized_example_vi', type: 'varchar', length: 2000 })
  normalizedExampleVi!: string;
  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder!: number;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null;
}

/** Many-to-many link; both FKs RESTRICT so categories/senses are never silently cascaded. */
@Entity('vocabulary_sense_categories')
@Index('vocabulary_sense_categories_category_idx', ['categoryId'])
export class VocabularySenseCategory {
  @PrimaryColumn({ name: 'sense_id', type: 'uuid' }) senseId!: string;
  @PrimaryColumn({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
