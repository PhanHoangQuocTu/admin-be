import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Role } from '../../database/entities/enums.js';
import { AuditAction, type AuditActionKey } from './audit.service.js';

export type AuditGroup = 'management' | 'security';
export const ACTION_GROUP = {
  USER_CREATED: 'management',
  USER_UPDATED: 'management',
  USER_ROLE_CHANGED: 'management',
  USER_STATUS_CHANGED: 'management',
  USER_ARCHIVED: 'management',
  USER_RESTORED: 'management',
  LOGIN_SUCCESS: 'security',
  LOGIN_FAILURE: 'security',
  LOGOUT: 'security',
  LOGOUT_ALL: 'security',
  REFRESH_REUSE_DETECTED: 'security',
  PASSWORD_CHANGED: 'security',
} as const satisfies Record<AuditActionKey, AuditGroup>;

const auditDate = () =>
  applyDecorators(
    ApiPropertyOptional({ type: String, format: 'date-time' }),
    IsOptional(),
    IsISO8601({ strict: true, strictSeparator: true }),
    Matches(
      /^(?!0000)\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/,
    ),
  );

export class AuditQueryDto {
  @ApiPropertyOptional({ enum: ['management', 'security'] })
  @IsOptional()
  @IsIn(['management', 'security'])
  group?: AuditGroup;

  @ApiPropertyOptional({ enum: Object.values(AuditAction) })
  @IsOptional()
  @IsIn(Object.values(AuditAction))
  action?: AuditActionKey;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @auditDate()
  from?: string;

  @auditDate()
  to?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9_-]+$/)
  cursor?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 50 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^[1-9]\d{0,2}$/.test(value)
      ? Number(value)
      : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class AuditAccountDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty({ type: String, enum: ['snapshot', 'current'], nullable: true })
  nameSource!: 'snapshot' | 'current' | null;
}

export class AuditSummaryDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
  @ApiProperty({ enum: ['management', 'security'] }) group!: AuditGroup;
  @ApiProperty({ enum: Object.values(AuditAction) }) action!: AuditActionKey;
  @ApiProperty({ type: AuditAccountDto, nullable: true })
  actor!: AuditAccountDto | null;
  @ApiProperty({ type: AuditAccountDto, nullable: true })
  target!: AuditAccountDto | null;
  @ApiProperty({ type: String, enum: Role, nullable: true })
  createdRole!: Role | null;
  @ApiProperty({ type: Number }) affectedCount!: number;
}

export class AuditPageDto {
  @ApiProperty({ type: [AuditSummaryDto] }) items!: AuditSummaryDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class AuditChangeDto {
  @ApiProperty({ type: String }) field!: string;
  @ApiProperty({ type: String, nullable: true }) before!: string | null;
  @ApiProperty({ type: String, nullable: true }) after!: string | null;
}

export class AuditDetailDto extends AuditSummaryDto {
  @ApiProperty({ type: String, nullable: true }) requestId!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: [String] }) affectedIds!: string[];
  @ApiProperty({ type: [AuditChangeDto] }) changes!: AuditChangeDto[];
}
