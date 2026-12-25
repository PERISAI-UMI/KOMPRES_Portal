export const DEFAULT_PAGE_SIZE = 10;
export const PAGE_PARAM_TOKEN = '__PAGE__';

export function resolvePageHref(template: string, page: number): string {
  return template.replaceAll(PAGE_PARAM_TOKEN, String(page));
}

export interface PaginatedSlice<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

/**
 * Memotong array menjadi 1 halaman dengan aman (clamp halaman ke 1..totalPages).
 */
export function paginateItems<T>(
  allItems: readonly T[],
  requestedPage: number,
  pageSize = DEFAULT_PAGE_SIZE,
): PaginatedSlice<T> {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const total = allItems.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage || 1)), totalPages);
  const startOffset = (page - 1) * safeSize;
  const items = allItems.slice(startOffset, startOffset + safeSize);

  return {
    items,
    page,
    pageSize: safeSize,
    total,
    totalPages,
    startIndex: total === 0 ? 0 : startOffset + 1,
    endIndex: total === 0 ? 0 : startOffset + items.length,
  };
}

/**
 * Menghasilkan daftar nomor halaman ringkas dengan elipsis (maks 7 slot).
 */
export function buildPageNumbers(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');

  pages.push(totalPages);
  return pages;
}
