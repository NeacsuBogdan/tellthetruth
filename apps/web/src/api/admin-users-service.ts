import { apiRequest } from './client';
import type { AdminUsersResponse, AppRole } from './contracts';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const listAdminUsers = (
  accessToken: string,
  input: { page: number; pageSize: number; search?: string },
): Promise<AdminUsersResponse> =>
  apiRequest<AdminUsersResponse>('admin/users', {
    headers: authHeaders(accessToken),
    query: {
      page: input.page,
      pageSize: input.pageSize,
      search: input.search,
    },
  });

export const updateAdminUserRole = (
  accessToken: string,
  userId: string,
  role: AppRole,
) =>
  apiRequest<{ id: string; email: string; role: AppRole; createdAt: string }>(`admin/users/${userId}/role`, {
    method: 'PATCH',
    headers: authHeaders(accessToken),
    body: JSON.stringify({ role }),
  });
