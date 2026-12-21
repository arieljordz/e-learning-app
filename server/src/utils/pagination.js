import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;

/** Zod fields for ?page=&limit= query parameters. */
export const paginationFields = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
};

export function toSkip({ page, limit }) {
  return (page - 1) * limit;
}

/** Shared paginated list shape: { items, pagination }. */
export function buildPage({ items, total, page, limit }) {
  return {
    items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
