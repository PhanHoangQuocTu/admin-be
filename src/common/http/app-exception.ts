import { HttpException } from '@nestjs/common';
import { ERROR_CATALOG, type ErrorCode } from './error-codes.js';

export interface FieldError {
  field: string;
  code: string;
  message: string;
  [extra: string]: unknown;
}

export interface AppExceptionOptions {
  /** Overrides the catalog message when the caller has a more specific one. */
  message?: string;
  errors?: FieldError[];
  /** Optional response headers such as Retry-After. */
  headers?: Record<string, string>;
}

/** Single business/HTTP error type; status and default message come from the catalog. */
export class AppException extends HttpException {
  readonly code: ErrorCode;
  readonly errors: FieldError[];
  readonly headers: Record<string, string>;

  constructor(code: ErrorCode, options: AppExceptionOptions = {}) {
    const definition = ERROR_CATALOG[code];
    const message = options.message ?? definition.message;
    super({ code, message }, definition.status);
    this.code = code;
    this.errors = options.errors ?? [];
    this.headers = options.headers ?? {};
  }
}

export const fieldError = (
  field: string,
  code: string,
  message: string,
): FieldError => ({ field, code, message });
