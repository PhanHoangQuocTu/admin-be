import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiResponse, type SchemaObject } from '@nestjs/swagger';

export const RAW_RESPONSE = 'rawResponse';
export const SUCCESS_MESSAGE = 'successMessage';

/** Binary/stream responses (file downloads) bypass the JSON envelope. */
export const RawResponse = () => SetMetadata(RAW_RESPONSE, true);

export interface SuccessMessage {
  code: string;
  message: string;
}

/** Sets the envelope `code`/`message` for a successful handler. */
export const SuccessResponse = (code: string, message: string) =>
  SetMetadata(SUCCESS_MESSAGE, { code, message } satisfies SuccessMessage);

/** Paginated handler result; the interceptor moves `items` to data and `meta` to the envelope. */
export class Paged<T = unknown[]> {
  constructor(
    readonly items: T,
    readonly meta: Record<string, unknown>,
  ) {}
}

const baseProperties: Record<string, SchemaObject> = {
  success: { type: 'boolean' },
  statusCode: { type: 'integer' },
  code: { type: 'string', example: 'SUCCESS' },
  message: { type: 'string' },
  errors: { type: 'array', items: { type: 'object' } },
  requestId: { type: 'string' },
  timestamp: { type: 'string', format: 'date-time' },
};

const envelopeRequired = [
  'success',
  'statusCode',
  'code',
  'message',
  'data',
  'meta',
  'errors',
  'requestId',
  'timestamp',
];

/** Documents the real standard envelope (spec §13.1) around a data schema. */
export function ApiEnvelope(
  data: SchemaObject,
  status = 200,
  paginated = false,
) {
  return applyDecorators(
    ApiResponse({
      status,
      schema: {
        type: 'object',
        required: envelopeRequired,
        properties: {
          ...baseProperties,
          success: { type: 'boolean', enum: [true] },
          statusCode: { type: 'integer', enum: [status] },
          data,
          meta: paginated
            ? {
                type: 'object',
                properties: {
                  pagination: {
                    type: 'object',
                    required: [
                      'page',
                      'limit',
                      'totalItems',
                      'totalPages',
                      'hasNextPage',
                      'hasPreviousPage',
                    ],
                    properties: {
                      page: { type: 'integer', minimum: 1 },
                      limit: { type: 'integer', minimum: 1, maximum: 100 },
                      totalItems: { type: 'integer', minimum: 0 },
                      totalPages: { type: 'integer', minimum: 0 },
                      hasNextPage: { type: 'boolean' },
                      hasPreviousPage: { type: 'boolean' },
                    },
                  },
                  sorting: { type: 'object', nullable: true },
                  filters: { type: 'object', nullable: true },
                },
              }
            : { nullable: true, type: 'object' },
        },
      },
    }),
  );
}

export const errorSchema: SchemaObject = {
  type: 'object',
  required: envelopeRequired,
  properties: {
    ...baseProperties,
    success: { type: 'boolean', enum: [false] },
    data: { nullable: true, type: 'object' },
    meta: { nullable: true, type: 'object' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['field', 'code', 'message'],
        properties: {
          field: { type: 'string', example: 'senses[0].ipaUS' },
          code: { type: 'string', example: 'REQUIRED_FIELD' },
          message: { type: 'string' },
        },
      },
    },
  },
};
