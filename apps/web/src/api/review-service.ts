import { apiRequest } from './client';
import type { CreateReviewInput, CreateReviewResponse, LocationReviewsResponse } from './contracts';

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const listLocationReviews = (
  publicId: string,
  query: { page: number; pageSize: number },
): Promise<LocationReviewsResponse> =>
  apiRequest<LocationReviewsResponse>(`locations/${publicId}/reviews`, {
    query,
  });

export const createReview = (
  accessToken: string,
  payload: CreateReviewInput,
): Promise<CreateReviewResponse> =>
  apiRequest<CreateReviewResponse>('reviews', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(payload),
  });
