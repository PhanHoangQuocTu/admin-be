import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PageQueryDto,
  SORT_ORDERS,
  toSortOrder,
  trimString,
  type SortOrder,
} from '../../../common/pagination/pagination.js';
import { collapseWhitespace } from '../../../common/text/normalize.js';
import { RecordStatus } from '../../../database/entities/enums.js';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const CATEGORY_SORT_FIELDS = [
  'sortOrder',
  'name',
  'slug',
  'status',
  'createdAt',
  'updatedAt',
] as const;
export type CategorySortField = (typeof CATEGORY_SORT_FIELDS)[number];

const toName = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? collapseWhitespace(value) : value,
);
const toSlug = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value,
);
const NON_ARCHIVED = [RecordStatus.ACTIVE, RecordStatus.INACTIVE];

export class CreateCategoryDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Food & Drink' })
  @toName
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 120,
    example: 'food-drink',
    description: 'Generated from the name when omitted.',
  })
  @IsOptional()
  @toSlug
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(SLUG_PATTERN, { message: 'slug' })
  slug?: string;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ enum: NON_ARCHIVED, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsIn(NON_ARCHIVED)
  status?: RecordStatus;

  @ApiPropertyOptional({
    minimum: 0,
    description: 'Defaults to the next free position.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  sortOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 100 })
  @IsOptional()
  @toName
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ minLength: 2, maxLength: 120 })
  @IsOptional()
  @toSlug
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(SLUG_PATTERN, { message: 'slug' })
  slug?: string;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  sortOrder?: number;
}

export class ChangeCategoryStatusDto {
  @ApiProperty({ enum: NON_ARCHIVED })
  @IsNotEmpty()
  @IsIn(NON_ARCHIVED)
  status!: RecordStatus;
}

export class RestoreCategoryDto {
  @ApiPropertyOptional({ enum: NON_ARCHIVED, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsIn(NON_ARCHIVED)
  status?: RecordStatus;
}

export class CategoriesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 100, description: 'Matches name or slug' })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: RecordStatus })
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @ApiPropertyOptional({ enum: CATEGORY_SORT_FIELDS, default: 'sortOrder' })
  @IsOptional()
  @IsIn(CATEGORY_SORT_FIELDS)
  sortBy: CategorySortField = 'sortOrder';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'ASC' })
  @IsOptional()
  @toSortOrder
  @IsIn(SORT_ORDERS)
  sortOrder: SortOrder = 'ASC';
}

export class CategoryResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ enum: RecordStatus }) status!: RecordStatus;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({
    description:
      'Non-archived Senses (of non-archived Entries) currently assigned to this Category.',
  })
  senseCount!: number;
  @ApiProperty({
    description:
      'Distinct non-archived Entries that own at least one counted Sense; can be lower than senseCount.',
  })
  entryCount!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: Date | null;
}
