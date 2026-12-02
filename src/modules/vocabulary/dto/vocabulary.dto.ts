import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PageQueryDto,
  SORT_ORDERS,
  toSortOrder,
  toStringList,
  trimString,
  type SortOrder,
} from '../../../common/pagination/pagination.js';
import { collapseWhitespace } from '../../../common/text/normalize.js';
import {
  IsUuidList,
  NoControlCharacters,
} from '../../../common/validation/decorators.js';
import {
  CefrLevel,
  PartOfSpeech,
  RecordStatus,
} from '../../../database/entities/enums.js';

export const VOCABULARY_SORT_FIELDS = [
  'word',
  'createdAt',
  'updatedAt',
  'status',
] as const;
export type VocabularySortField = (typeof VOCABULARY_SORT_FIELDS)[number];
export const MAX_SENSES = 30;
export const MAX_EXAMPLES = 50;
export const MAX_CATEGORIES_PER_SENSE = 20;
export const VOCABULARY_BULK_MAX = 100;
export const UNASSIGNED_CEFR = 'UNASSIGNED';
const NON_ARCHIVED = [RecordStatus.ACTIVE, RecordStatus.INACTIVE];

const clean = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? collapseWhitespace(value) : value,
);
const cleanOrNull = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() || null : value,
);

// ---------------------------------------------------------------- create

export class ExampleDto {
  @ApiProperty({ maxLength: 2000, example: 'I read a book every day.' })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(2000)
  @NoControlCharacters()
  exampleEn!: string;

  @ApiProperty({ maxLength: 2000, example: 'Tôi đọc một quyển sách mỗi ngày.' })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(2000)
  @NoControlCharacters()
  exampleVi!: string;
}

export class SenseFieldsDto {
  @ApiProperty({ enum: PartOfSpeech })
  @IsNotEmpty()
  @IsEnum(PartOfSpeech)
  partOfSpeech!: PartOfSpeech;

  @ApiProperty({ maxLength: 255, example: '/bʊk/' })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  @NoControlCharacters()
  ipaUS!: string;

  @ApiPropertyOptional({ maxLength: 255, nullable: true })
  @IsOptional()
  @cleanOrNull
  @IsString()
  @MaxLength(255)
  @NoControlCharacters()
  ipaUK?: string | null;

  @ApiProperty({ maxLength: 1000, example: 'Quyển sách' })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(1000)
  @NoControlCharacters()
  meaningVi!: string;

  @ApiPropertyOptional({
    enum: CefrLevel,
    nullable: true,
    description: 'Assigned manually; null/omitted means Unassigned.',
  })
  @IsOptional()
  @IsEnum(CefrLevel)
  cefrLevel?: CefrLevel | null;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsUuidList()
  @ArrayMaxSize(MAX_CATEGORIES_PER_SENSE)
  @ArrayUnique()
  categoryIds?: string[];

  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @cleanOrNull
  @IsString()
  @MaxLength(2000)
  usageNote?: string | null;
}

export class SenseDto extends SenseFieldsDto {
  @ApiProperty({ type: () => [ExampleDto], minItems: 1 })
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXAMPLES)
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples!: ExampleDto[];
}

export class CreateVocabularyDto {
  @ApiProperty({ maxLength: 255, example: 'book' })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  @NoControlCharacters()
  word!: string;

  @ApiPropertyOptional({ enum: NON_ARCHIVED, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsIn(NON_ARCHIVED)
  status?: RecordStatus;

  @ApiProperty({ type: () => [SenseDto], minItems: 1 })
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SENSES)
  @ValidateNested({ each: true })
  @Type(() => SenseDto)
  senses!: SenseDto[];
}

// ---------------------------------------------------------------- update

export class UpdateExampleDto extends ExampleDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Present for persisted examples; omit for new ones.',
  })
  @IsOptional()
  @IsUUID('all')
  id?: string;
}

export class UpdateSenseDto extends SenseFieldsDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Present for persisted senses; omit for new ones.',
  })
  @IsOptional()
  @IsUUID('all')
  id?: string;

  @ApiProperty({ type: () => [UpdateExampleDto], minItems: 1 })
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_EXAMPLES)
  @ValidateNested({ each: true })
  @Type(() => UpdateExampleDto)
  examples!: UpdateExampleDto[];

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Persisted examples of this sense to remove (soft). Every persisted example must be either present in `examples` or listed here.',
  })
  @IsOptional()
  @IsUuidList()
  @ArrayMaxSize(MAX_EXAMPLES)
  @ArrayUnique()
  removedExampleIds?: string[];
}

export class UpdateVocabularyDto {
  @ApiProperty({
    description: 'Version read with the entry; stale versions get 409.',
  })
  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  version!: number;

  @ApiProperty({ maxLength: 255 })
  @clean
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  @NoControlCharacters()
  word!: string;

  @ApiProperty({ type: () => [UpdateSenseDto], minItems: 1 })
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SENSES)
  @ValidateNested({ each: true })
  @Type(() => UpdateSenseDto)
  senses!: UpdateSenseDto[];

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Persisted senses to remove (soft). Every persisted sense must be either present in `senses` or listed here, so a partial payload can never remove content by accident.',
  })
  @IsOptional()
  @IsUuidList()
  @ArrayMaxSize(MAX_SENSES)
  @ArrayUnique()
  removedSenseIds?: string[];
}

export class ChangeVocabularyStatusDto {
  @ApiProperty({ enum: NON_ARCHIVED })
  @IsNotEmpty()
  @IsIn(NON_ARCHIVED)
  status!: RecordStatus;
}

export class RestoreVocabularyDto {
  @ApiPropertyOptional({ enum: NON_ARCHIVED, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsIn(NON_ARCHIVED)
  status?: RecordStatus;
}

export class BulkVocabularyStatusDto {
  @ApiProperty({ type: [String], maxItems: VOCABULARY_BULK_MAX })
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(VOCABULARY_BULK_MAX)
  @ArrayUnique()
  @IsUuidList()
  ids!: string[];

  @ApiProperty({ enum: NON_ARCHIVED })
  @IsNotEmpty()
  @IsIn(NON_ARCHIVED)
  status!: RecordStatus;
}

// ---------------------------------------------------------------- query

export class VocabularyQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Matches the English word or any Vietnamese meaning.',
  })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: PartOfSpeech,
    isArray: true,
    description: 'Comma separated or repeated. Matches a single active Sense.',
  })
  @IsOptional()
  @toStringList
  @IsArray()
  @ArrayMaxSize(11)
  @IsEnum(PartOfSpeech, { each: true })
  partOfSpeech?: PartOfSpeech[];

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @toStringList
  @IsArray()
  @ArrayMaxSize(MAX_CATEGORIES_PER_SENSE)
  @IsUuidList()
  categoryIds?: string[];

  @ApiPropertyOptional({
    isArray: true,
    enum: [...Object.values(CefrLevel), UNASSIGNED_CEFR],
    description:
      'UNASSIGNED selects senses without a CEFR level. All Sense-level filters must hold on the SAME Sense.',
  })
  @IsOptional()
  @toStringList
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn([...Object.values(CefrLevel), UNASSIGNED_CEFR], { each: true })
  cefrLevels?: string[];

  @ApiPropertyOptional({ enum: RecordStatus })
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @ApiPropertyOptional({ enum: VOCABULARY_SORT_FIELDS, default: 'updatedAt' })
  @IsOptional()
  @IsIn(VOCABULARY_SORT_FIELDS)
  sortBy: VocabularySortField = 'updatedAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'DESC' })
  @IsOptional()
  @toSortOrder
  @IsIn(SORT_ORDERS)
  sortOrder: SortOrder = 'DESC';
}

// ---------------------------------------------------------------- responses

export class CategoryRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
}

export class ExampleResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() exampleEn!: string;
  @ApiProperty() exampleVi!: string;
  @ApiProperty() sortOrder!: number;
}

export class SenseResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: PartOfSpeech }) partOfSpeech!: PartOfSpeech;
  @ApiProperty({ example: 'Danh từ' }) partOfSpeechLabel!: string;
  @ApiProperty() ipaUS!: string;
  @ApiProperty({ nullable: true }) ipaUK!: string | null;
  @ApiProperty() meaningVi!: string;
  @ApiProperty({ enum: CefrLevel, nullable: true })
  cefrLevel!: CefrLevel | null;
  @ApiProperty({ type: [CategoryRefDto] }) categories!: CategoryRefDto[];
  @ApiProperty({ nullable: true }) usageNote!: string | null;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ type: [ExampleResponseDto] }) examples!: ExampleResponseDto[];
}

export class VocabularyDetailDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() word!: string;
  @ApiProperty({ enum: RecordStatus }) status!: RecordStatus;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: Date | null;
  @ApiProperty({ type: [SenseResponseDto] }) senses!: SenseResponseDto[];
}

export class VocabularySummaryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() word!: string;
  @ApiProperty({ enum: RecordStatus }) status!: RecordStatus;
  @ApiProperty() sensesCount!: number;
  @ApiProperty({ enum: PartOfSpeech, isArray: true })
  uniquePartsOfSpeech!: PartOfSpeech[];
  @ApiProperty({
    description:
      'Distinct CEFR levels of the senses; null stands for Unassigned.',
    nullable: true,
    isArray: true,
  })
  cefrLevels!: Array<CefrLevel | null>;
  @ApiProperty({ type: [CategoryRefDto] }) categories!: CategoryRefDto[];
  @ApiProperty({ nullable: true }) primaryIPA!: string | null;
  @ApiProperty() hasMultiplePronunciations!: boolean;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
  @ApiProperty() version!: number;
}

export class BulkVocabularyResultDto {
  @ApiProperty() affectedCount!: number;
  @ApiProperty({ type: [String] }) updatedIds!: string[];
}
