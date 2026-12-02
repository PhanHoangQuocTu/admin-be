import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  likePattern,
  offsetOf,
  PageQueryDto,
  pageResult,
} from './pagination.js';

const parse = async (input: Record<string, unknown>) => {
  const dto = plainToInstance(PageQueryDto, input);
  return { dto, errors: await validate(dto) };
};

describe('pagination', () => {
  it('applies defaults page=1, limit=20', async () => {
    const { dto, errors } = await parse({});
    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({ page: 1, limit: 20 });
  });

  it.each([10, 20, 50, 100])(
    'accepts supported page size %i',
    async (limit) => {
      expect((await parse({ limit: String(limit) })).errors).toHaveLength(0);
    },
  );

  it.each([
    { page: '0' },
    { page: '-3' },
    { page: 'abc' },
    { page: '1.5' },
    { limit: '101' },
    { limit: '15' },
    { limit: '0' },
    { limit: 'x' },
  ])('rejects invalid query %j', async (input) => {
    expect((await parse(input)).errors.length).toBeGreaterThan(0);
  });

  it('computes the offset from page and limit', () => {
    expect(offsetOf({ page: 1, limit: 20 })).toBe(0);
    expect(offsetOf({ page: 3, limit: 50 })).toBe(100);
  });

  it('builds the §13.3 meta with navigation flags', () => {
    const first = pageResult(
      ['a'],
      125,
      { page: 1, limit: 20 },
      { sortBy: 'createdAt', sortOrder: 'DESC' },
      { status: 'ACTIVE', search: undefined, ids: [] },
    );
    expect(first.meta).toEqual({
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 125,
        totalPages: 7,
        hasNextPage: true,
        hasPreviousPage: false,
      },
      sorting: { sortBy: 'createdAt', sortOrder: 'DESC' },
      filters: { status: 'ACTIVE' },
    });
    const last = pageResult([], 125, { page: 7, limit: 20 });
    expect(last.meta).toMatchObject({
      pagination: { hasNextPage: false, hasPreviousPage: true },
      sorting: null,
      filters: null,
    });
  });

  it('reports zero pages for an empty result', () => {
    const empty = pageResult([], 0, { page: 1, limit: 20 });
    expect(empty.meta).toMatchObject({
      pagination: {
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
  });

  it('escapes LIKE wildcards so user text is matched literally', () => {
    expect(likePattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
    expect(likePattern('book')).toBe('%book%');
  });
});
