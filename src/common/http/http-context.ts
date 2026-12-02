import type { Request } from 'express';

export interface HttpRequest extends Request {
  requestId?: string;
}
