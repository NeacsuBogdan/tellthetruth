export type UserRole = 'USER' | 'OWNER' | 'ADMIN';

export interface PaginationQuery {
  page: number;
  pageSize: number;
}

export interface PaginatedResponse<TItem> {
  items: TItem[];
  page: number;
  pageSize: number;
  total: number;
}
