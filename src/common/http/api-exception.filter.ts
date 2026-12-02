import {
  Catch,
  HttpException,
  Injectable,
  PayloadTooLargeException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppLogger } from '../../infrastructure/logger/app-logger.js';
import { AppException, type FieldError } from './app-exception.js';
import { ERROR_CATALOG, type ErrorCode } from './error-codes.js';
import type { HttpRequest } from './http-context.js';

/** Unique-index names (see migrations) mapped to their business conflict code. */
const UNIQUE_CONSTRAINT_ERRORS: Record<string, ErrorCode> = {
  users_normalized_email_unique: 'USER_EMAIL_ALREADY_EXISTS',
  vocabulary_entries_normalized_word_unique: 'VOCABULARY_ALREADY_EXISTS',
  vocabulary_senses_identity_unique: 'VOCABULARY_SENSE_DUPLICATE',
  vocabulary_examples_identity_unique: 'VOCABULARY_EXAMPLE_DUPLICATE',
  vocabulary_categories_slug_unique: 'CATEGORY_SLUG_ALREADY_EXISTS',
  vocabulary_categories_normalized_name_unique: 'CATEGORY_ALREADY_EXISTS',
};

const STATUS_CODES: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'AUTH_UNAUTHORIZED',
  403: 'ACCESS_FORBIDDEN',
  404: 'RESOURCE_NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMIT_EXCEEDED',
  503: 'SERVICE_UNAVAILABLE',
};

interface Resolved {
  code: ErrorCode;
  errors: FieldError[];
  headers: Record<string, string>;
  message?: string;
}

function hasProperty<K extends string>(
  value: unknown,
  key: K,
): value is Record<K, unknown> {
  return typeof value === 'object' && value !== null && key in value;
}

function resolve(exception: unknown): Resolved {
  if (exception instanceof AppException)
    return {
      code: exception.code,
      errors: exception.errors,
      headers: exception.headers,
      // Honors per-call overrides such as a more specific Vietnamese message.
      message: (exception.getResponse() as { message: string }).message,
    };
  // multer maps LIMIT_FILE_SIZE to this exact exception; only imports upload files.
  if (
    exception instanceof PayloadTooLargeException &&
    exception.message === 'File too large'
  )
    return { code: 'IMPORT_FILE_TOO_LARGE', errors: [], headers: {} };
  if (exception instanceof HttpException)
    return {
      code: STATUS_CODES[exception.getStatus()] ?? 'INTERNAL_SERVER_ERROR',
      errors: [],
      headers: {},
    };
  if (hasProperty(exception, 'type')) {
    if (exception.type === 'entity.parse.failed')
      return {
        code: 'BAD_REQUEST',
        errors: [],
        headers: {},
        message: 'Dữ liệu JSON không hợp lệ.',
      };
    if (exception.type === 'entity.too.large')
      return { code: 'PAYLOAD_TOO_LARGE', errors: [], headers: {} };
  }
  if (hasProperty(exception, 'code')) {
    if (exception.code === '23505') {
      const constraint = hasProperty(exception, 'constraint')
        ? exception.constraint
        : undefined;
      return {
        code:
          (typeof constraint === 'string'
            ? UNIQUE_CONSTRAINT_ERRORS[constraint]
            : undefined) ?? 'CONFLICT',
        errors: [],
        headers: {},
      };
    }
    // 23503 foreign_key_violation, 23001 restrict_violation (ON DELETE RESTRICT)
    if (exception.code === '23503' || exception.code === '23001')
      return { code: 'CONFLICT', errors: [], headers: {} };
  }
  return { code: 'INTERNAL_SERVER_ERROR', errors: [], headers: {} };
}

@Catch()
@Injectable()
export class ApiExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<HttpRequest>();
    const response = context.getResponse<Response>();
    const resolved = resolve(exception);
    const definition = ERROR_CATALOG[resolved.code];
    if (definition.status >= 500)
      this.logger.error({
        event: 'request_failed',
        requestId: request.requestId,
        code: resolved.code,
        errorType: exception instanceof Error ? exception.name : 'UnknownError',
        frames:
          exception instanceof Error
            ? exception.stack
                ?.split('\n')
                .slice(1)
                .filter((line) => /^\s+at /.test(line))
                .slice(0, 12)
            : undefined,
      });
    for (const [name, value] of Object.entries(resolved.headers))
      response.setHeader(name, value);
    response.status(definition.status).json({
      success: false,
      statusCode: definition.status,
      code: resolved.code,
      message: resolved.message ?? definition.message,
      data: null,
      meta: null,
      errors: resolved.errors,
      requestId: request.requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
