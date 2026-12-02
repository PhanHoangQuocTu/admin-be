import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { normalizeEmail } from '../../../common/text/normalize.js';
import { FullName } from '../../../common/validation/decorators.js';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../password-policy.js';

export class LoginDto {
  @ApiProperty({ example: 'admin@example.com', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  )
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  /** No strength rules here: policy applies when a password is set, not when it is used. */
  @ApiProperty({ maxLength: PASSWORD_MAX_LENGTH, writeOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class UpdateOwnProfileDto {
  @ApiProperty({ minLength: 2, maxLength: 150 })
  @FullName()
  fullName!: string;
}

export class ChangePasswordDto {
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 150,
    description: 'Required when the account must complete first-time setup.',
  })
  @ValidateIf((_input: unknown, value: unknown) => value !== undefined)
  @FullName()
  fullName?: string;

  @ApiProperty({ writeOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @ApiProperty({
    writeOnly: true,
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  newPassword!: string;

  @ApiProperty({ writeOnly: true })
  @IsNotEmpty()
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  confirmPassword!: string;
}

export class AuthUserDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ['SUPER_ADMIN', 'ADMIN', 'LEARNER'] }) role!: string;
  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'] }) status!: string;
}

export class LoginResponseDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty({ example: 'Bearer' }) tokenType!: 'Bearer';
  @ApiProperty({ description: 'Access token lifetime in seconds' })
  expiresIn!: number;
  @ApiProperty({
    description:
      'True when the account must submit its full name and change its password before using the console.',
  })
  requiresPasswordChange!: boolean;
  @ApiProperty({ type: AuthUserDto }) user!: AuthUserDto;
  @ApiProperty({ type: [String], example: ['dashboard:read', 'users:read'] })
  permissions!: string[];
}

export class MeResponseDto extends AuthUserDto {
  @ApiProperty({ type: [String] }) permissions!: string[];
  @ApiProperty() mustChangePassword!: boolean;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  lastLoginAt!: Date | null;
}
