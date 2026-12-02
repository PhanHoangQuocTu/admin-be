import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  normalizeEmail,
  collapseWhitespace,
} from '../../../common/text/normalize.js';
import {
  PageQueryDto,
  toSortOrder,
  trimString,
  type SortOrder,
  SORT_ORDERS,
} from '../../../common/pagination/pagination.js';
import { RecordStatus, Role } from '../../../database/entities/enums.js';
import { IsUuidList } from '../../../common/validation/decorators.js';
import { PASSWORD_MAX_LENGTH } from '../../auth/password-policy.js';

export const USER_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'fullName',
  'email',
  'role',
  'status',
  'lastLoginAt',
] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];
export const BULK_MAX = 100;

const toFullName = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? collapseWhitespace(value) : value,
);
const toEmail = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizeEmail(value) : value,
);

export class CreateUserDto {
  @ApiProperty({ minLength: 2, maxLength: 150 })
  @toFullName
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @ApiProperty({ maxLength: 254 })
  @toEmail
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ enum: Role, default: Role.LEARNER })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({
    enum: [RecordStatus.ACTIVE, RecordStatus.INACTIVE],
    default: RecordStatus.ACTIVE,
  })
  @IsOptional()
  @IsIn([RecordStatus.ACTIVE, RecordStatus.INACTIVE])
  status?: RecordStatus;

  @ApiPropertyOptional({
    writeOnly: true,
    description:
      'Required when creating an ADMIN (SUPER_ADMIN only). The account is forced to change it at first login. Not allowed for LEARNER.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  initialPassword?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 150 })
  @IsOptional()
  @toFullName
  @IsNotEmpty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ maxLength: 254 })
  @IsOptional()
  @toEmail
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email?: string;
}

export class ChangeUserStatusDto {
  @ApiProperty({ enum: [RecordStatus.ACTIVE, RecordStatus.INACTIVE] })
  @IsNotEmpty()
  @IsIn([RecordStatus.ACTIVE, RecordStatus.INACTIVE])
  status!: RecordStatus;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ChangeUserRoleDto {
  @ApiProperty({ enum: Role })
  @IsNotEmpty()
  @IsEnum(Role)
  role!: Role;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiPropertyOptional({
    writeOnly: true,
    description:
      'Required when promoting an account that has no password yet. Forces a password change at first login.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  initialPassword?: string;
}

export class RestoreUserDto {
  @ApiPropertyOptional({
    enum: [RecordStatus.ACTIVE, RecordStatus.INACTIVE],
    description:
      'Defaults to ACTIVE for learners and INACTIVE for administrators (who must also change their password).',
  })
  @IsOptional()
  @IsIn([RecordStatus.ACTIVE, RecordStatus.INACTIVE])
  status?: RecordStatus;
}

export class BulkUserStatusDto {
  @ApiProperty({ type: [String], maxItems: BULK_MAX })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_MAX)
  @ArrayUnique()
  @IsUuidList()
  userIds!: string[];

  @ApiProperty({ enum: [RecordStatus.ACTIVE, RecordStatus.INACTIVE] })
  @IsNotEmpty()
  @IsIn([RecordStatus.ACTIVE, RecordStatus.INACTIVE])
  status!: RecordStatus;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UsersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Matches fullName or email',
  })
  @IsOptional()
  @trimString
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: RecordStatus })
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ enum: USER_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(USER_SORT_FIELDS)
  sortBy: UserSortField = 'createdAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'DESC' })
  @IsOptional()
  @toSortOrder
  @IsIn(SORT_ORDERS)
  sortOrder: SortOrder = 'DESC';
}

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: Role }) role!: Role;
  @ApiProperty({ enum: RecordStatus }) status!: RecordStatus;
  @ApiProperty({
    description: 'Credential readiness only; never the credential itself.',
  })
  hasPassword!: boolean;
  @ApiProperty() mustChangePassword!: boolean;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: Date | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  lastActiveAt!: Date | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  archivedAt!: Date | null;
}

export class BulkStatusResultDto {
  @ApiProperty() affectedCount!: number;
  @ApiProperty({ type: [String] }) updatedIds!: string[];
}
