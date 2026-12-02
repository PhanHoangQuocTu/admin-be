import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PageQueryDto,
  SORT_ORDERS,
  toSortOrder,
  trimString,
  type SortOrder,
} from '../../../common/pagination/pagination.js';
import {
  ImportBatchStatus,
  ImportFileType,
  ImportRowStatus,
} from '../../../database/entities/enums.js';

export const IMPORT_SORT_FIELDS = [
  'createdAt',
  'fileName',
  'status',
  'totalRows',
] as const;
export type ImportSortField = (typeof IMPORT_SORT_FIELDS)[number];

export class UploadImportDto {
  @ApiPropertyOptional({
    maxLength: 255,
    description:
      'Worksheet to read from an external XLSX. Defaults to "Vocabulary" (the template sheet) or the first data sheet.',
  })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(255)
  sheet?: string;
}

export class SaveMappingDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string', nullable: true },
    description:
      'target column → source header. Targets: word, ipa_us, ipa_uk, part_of_speech, meaning_vi, cefr_level, categories, usage_note, example_en, example_vi, status. Required targets: word, ipa_us, part_of_speech, meaning_vi, example_en, example_vi.',
    example: { word: 'Word', ipa_us: 'IPA US', part_of_speech: 'POS' },
  })
  @IsNotEmpty()
  @IsObject()
  mapping!: Record<string, string | null>;
}

export class ImportListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100, description: 'Matches the file name' })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ImportBatchStatus })
  @IsOptional()
  @IsEnum(ImportBatchStatus)
  status?: ImportBatchStatus;

  @ApiPropertyOptional({ enum: ImportFileType })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(ImportFileType)
  fileType?: ImportFileType;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({ enum: IMPORT_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(IMPORT_SORT_FIELDS)
  sortBy: ImportSortField = 'createdAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'DESC' })
  @IsOptional()
  @toSortOrder
  @IsIn(SORT_ORDERS)
  sortOrder: SortOrder = 'DESC';
}

export class ImportRowsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Matches the English word',
  })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: [...Object.values(ImportRowStatus), 'IMPORTED', 'SKIPPED', 'FAILED'],
    description:
      'Validation status (VALID, INVALID, DUPLICATE, WARNING, CONFLICT) or import result (IMPORTED, SKIPPED, FAILED).',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsIn([...Object.values(ImportRowStatus), 'IMPORTED', 'SKIPPED', 'FAILED'])
  status?: string;
}

export class ErrorReportQueryDto {
  @ApiPropertyOptional({ enum: ['csv', 'xlsx'], default: 'csv' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsIn(['csv', 'xlsx'])
  format?: 'csv' | 'xlsx';
}
