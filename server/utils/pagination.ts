export interface PaginationOptions {
  defaultLimit: number;
  maxLimit: number;
}

export interface ParsedPagination {
  page: number;
  limit: number;
  skip: number;
}

export function parsePagination(
  query: { page?: unknown; limit?: unknown },
  options: PaginationOptions
): ParsedPagination {
  const rawPage = Number(query.page);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawLimit = Number(query.limit);
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(options.maxLimit, Math.floor(rawLimit))
      : Math.min(options.maxLimit, options.defaultLimit);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}
