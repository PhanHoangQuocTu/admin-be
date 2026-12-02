import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { HttpRequest } from './http-context.js';

/** Correlation/forensic data carried into services, audit logs and import operations. */
export interface RequestMeta {
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export function requestMetaOf(request: HttpRequest): RequestMeta {
  return {
    requestId: request.requestId ?? 'unknown',
    ipAddress: request.ip ? request.ip.slice(0, 64) : null,
    userAgent: request.get('user-agent')?.slice(0, 512) ?? null,
  };
}

export const Meta = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestMeta =>
    requestMetaOf(context.switchToHttp().getRequest<HttpRequest>()),
);
