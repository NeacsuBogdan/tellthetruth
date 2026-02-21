import { apiRequest } from './client';
import type { OwnerAnalyticsResponse, OwnerLocationAnalyticsResponse } from './contracts';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const getOwnerAnalytics = (accessToken: string): Promise<OwnerAnalyticsResponse> =>
  apiRequest<OwnerAnalyticsResponse>('owner/analytics', {
    headers: authHeaders(accessToken),
  });

export const getOwnerLocationAnalytics = (
  accessToken: string,
  locationId: string,
): Promise<OwnerLocationAnalyticsResponse> =>
  apiRequest<OwnerLocationAnalyticsResponse>(`owner/locations/${locationId}/analytics`, {
    headers: authHeaders(accessToken),
  });

