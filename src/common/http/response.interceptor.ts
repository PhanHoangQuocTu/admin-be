import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map } from 'rxjs';
import {
  Paged,
  RAW_RESPONSE,
  SUCCESS_MESSAGE,
  type SuccessMessage,
} from './api-contract.js';
import {
  DEFAULT_SUCCESS_CODE,
  DEFAULT_SUCCESS_MESSAGE,
} from './error-codes.js';
import type { HttpRequest } from './http-context.js';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE, targets))
      return next.handle();
    const message = this.reflector.getAllAndOverride<
      SuccessMessage | undefined
    >(SUCCESS_MESSAGE, targets);
    const http = context.switchToHttp();
    const request = http.getRequest<HttpRequest>();
    const response = http.getResponse<Response>();
    return next.handle().pipe(
      map((result: unknown) => {
        const paged = result instanceof Paged;
        return {
          success: true,
          statusCode: response.statusCode,
          code: message?.code ?? DEFAULT_SUCCESS_CODE,
          message: message?.message ?? DEFAULT_SUCCESS_MESSAGE,
          data: paged ? result.items : (result ?? null),
          meta: paged ? result.meta : null,
          errors: [],
          requestId: request.requestId,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
