import { apiRequest } from './client';
import type {
  AdminOverview,
  CreateReportInput,
  CreateReportResponse,
  ModerationQueueItem,
  PaginatedResponse,
  ReportTargetType,
} from './contracts';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const createReport = (
  accessToken: string,
  payload: CreateReportInput,
): Promise<CreateReportResponse> =>
  apiRequest<CreateReportResponse>('reports', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });

export const getAdminOverview = (accessToken: string): Promise<AdminOverview> =>
  apiRequest<AdminOverview>('admin/overview', {
    headers: authHeaders(accessToken),
  });

export const listModerationQueue = (
  accessToken: string,
  query: { page: number; pageSize: number; targetType?: ReportTargetType },
): Promise<PaginatedResponse<ModerationQueueItem>> =>
  apiRequest<PaginatedResponse<ModerationQueueItem>>('admin/moderation/reports', {
    headers: authHeaders(accessToken),
    query,
  });

export const hideModerationReview = (
  accessToken: string,
  reviewId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`admin/moderation/reviews/${reviewId}/hide`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({}),
  });

export const unhideModerationReview = (
  accessToken: string,
  reviewId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`admin/moderation/reviews/${reviewId}/unhide`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({}),
  });

export const deleteModerationReview = (
  accessToken: string,
  reviewId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`admin/moderation/reviews/${reviewId}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
    body: JSON.stringify({}),
  });

export const hideModerationLocation = (
  accessToken: string,
  locationId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`admin/moderation/locations/${locationId}/hide`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({}),
  });

export const unhideModerationLocation = (
  accessToken: string,
  locationId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`admin/moderation/locations/${locationId}/unhide`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({}),
  });

