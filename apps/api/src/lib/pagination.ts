import { type PaginatedDTO } from "@prospectflow/shared";

export function paginate<T>(
  items: T[],
  total: number,
  page: number,
  perPage: number
): PaginatedDTO<T> {
  return {
    items,
    page,
    perPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / perPage))
  };
}

export function skipTake(page: number, perPage: number): { skip: number; take: number } {
  return { skip: (page - 1) * perPage, take: perPage };
}
