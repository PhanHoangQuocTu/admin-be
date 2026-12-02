import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  isUUID,
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import { collapseWhitespace, hasControlCharacters } from '../text/normalize.js';

export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 150;

export const FullName = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? collapseWhitespace(value) : value,
    ),
    IsNotEmpty(),
    IsString(),
    MinLength(FULL_NAME_MIN_LENGTH),
    MaxLength(FULL_NAME_MAX_LENGTH),
    NoControlCharacters(),
  );

export const UUID_LIST_CONSTRAINT = 'isUuidList';
export const UUID_LIST_PREFIX = `${UUID_LIST_CONSTRAINT}:`;

/**
 * Validates an array of UUIDs and reports *which* indexes are invalid, so the field
 * mapper can emit precise paths such as `senses[2].categoryIds[1]` (class-validator's
 * built-in `each` option only reports the property as a whole).
 */
export function IsUuidList(options?: ValidationOptions) {
  return (target: object, propertyName: string): void =>
    registerDecorator({
      name: UUID_LIST_CONSTRAINT,
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) =>
          Array.isArray(value) && value.every((item) => isUUID(item, 'all')),
        defaultMessage: (args: ValidationArguments) => {
          const value = args.value as unknown;
          const bad = Array.isArray(value)
            ? value.flatMap((item, index) =>
                isUUID(item, 'all') ? [] : [index],
              )
            : [];
          return `${UUID_LIST_PREFIX}${bad.join(',')}`;
        },
      },
    });
}

/** Rejects control characters while allowing Unicode text. */
export function NoControlCharacters(
  options?: ValidationOptions,
): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'noControlCharacters',
      target: target.constructor,
      propertyName: String(propertyName),
      options,
      validator: {
        validate: (value: unknown) =>
          typeof value !== 'string' || !hasControlCharacters(value),
      },
    });
}
