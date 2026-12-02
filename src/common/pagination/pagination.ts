import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Paged } from '../http/api-contract.js';

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;
export const SORT_ORDERS = ['ASC', 'DESC'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Shared page/limit validation; feature queries add their own sortBy whitelist. */
export class PageQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: DEFAULT_PAGE_SIZE, enum: PAGE_SIZES })
  @Type(() => Number)
  @IsInt()
  @IsIn(PAGE_SIZES)
  limit: number = DEFAULT_PAGE_SIZE;
}

export const toSortOrder = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value,
);

/** `?a=1,2&a=3` and `?a[]=...` styles collapse to one trimmed string array. */
export const toStringList = Transform(({ value }: { value: unknown }) => {
  if (value === undefined || value === '') return undefined;
  const parts = (Array.isArray(value) ? value : [value]).flatMap((item) =>
    typeof item === 'string' ? item.split(',') : [item],
  );
  return parts
    .map((item) => (typeof item === 'string' ? item.trim() : item))
    .filter((item) => item !== '');
});

export const trimString = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

export const offsetOf = (query: { page: number; limit: number }): number =>
  (query.page - 1) * query.limit;

export function pageResult<T>(
  items: T[],
  total: number,
  query: { page: number; limit: number },
  sorting?: { sortBy: string; sortOrder: SortOrder },
  filters?: Record<string, unknown>,
): Paged<T[]> {
  const totalPages = Math.ceil(total / query.limit);
  const activeFilters = filters
    ? Object.fromEntries(
        Object.entries(filters).filter(
          ([, value]) =>
            value !== undefined &&
            value !== null &&
            !(Array.isArray(value) && value.length === 0),
        ),
      )
    : undefined;
  return new Paged(items, {
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems: total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
    sorting: sorting ?? null,
    filters: activeFilters ?? null,
  });
}

/** Escapes LIKE wildcards so user text is matched literally (always parameterized). */
export const likePattern = (text: string): string =>
  `%${text.replace(/[\\%_]/g, '\\$&')}%`;
