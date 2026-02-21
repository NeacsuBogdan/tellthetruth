import { apiRequest } from './client';
import type {
  CreateLocationInput,
  ListLocationsInput,
  LocationDetails,
  LocationSummary,
  MediaKind,
  PaginatedResponse,
  RecommendationsRequestInput,
  RecommendationsResponse,
  UpdateLocationInput,
} from './contracts';

const toSummary = (item: LocationDetails): LocationSummary => ({
  id: item.id,
  publicId: item.publicId,
  name: item.name,
  category: item.category,
  addressText: item.addressText,
  lat: item.lat,
  lng: item.lng,
  tags: item.tags,
  averageRating: item.averageRating,
  reviewCount: item.reviewCount,
  status: item.status,
  coverUrl: item.coverUrl,
});

export const listLocations = (input: ListLocationsInput): Promise<PaginatedResponse<LocationSummary>> =>
  apiRequest<PaginatedResponse<LocationSummary>>('locations', {
    query: {
      page: input.page,
      pageSize: input.pageSize,
      search: input.search,
      category: input.category,
    },
  });

export const getLocationDetails = (publicId: string): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`locations/${publicId}`);

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export const listRecommendations = (
  input: RecommendationsRequestInput & { accessToken?: string | null },
): Promise<RecommendationsResponse> =>
  apiRequest<RecommendationsResponse>('recommendations', {
    method: 'POST',
    headers: input.accessToken ? authHeaders(input.accessToken) : undefined,
    body: JSON.stringify({
      lat: input.lat,
      lng: input.lng,
      sessionId: input.sessionId,
      limit: input.limit,
      category: input.category,
      tags: input.tags,
    }),
  });

export const listOwnedLocations = (
  accessToken: string,
  input: ListLocationsInput,
): Promise<PaginatedResponse<LocationDetails>> =>
  apiRequest<PaginatedResponse<LocationDetails>>('owner/locations', {
    query: {
      page: input.page,
      pageSize: input.pageSize,
      search: input.search,
      category: input.category,
    },
    headers: authHeaders(accessToken),
  });

export const getOwnedLocation = (accessToken: string, id: string): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`owner/locations/${id}`, {
    headers: authHeaders(accessToken),
  });

export const createOwnedLocation = (
  accessToken: string,
  input: CreateLocationInput,
): Promise<LocationDetails> =>
  apiRequest<LocationDetails>('owner/locations', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  });

export const updateOwnedLocation = (
  accessToken: string,
  id: string,
  input: UpdateLocationInput,
): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`owner/locations/${id}`, {
    method: 'PATCH',
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  });

export const deleteOwnedLocation = (accessToken: string, id: string): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`owner/locations/${id}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });

export const claimLocation = (
  accessToken: string,
  locationPublicId: string,
): Promise<LocationDetails> =>
  apiRequest<LocationDetails>('owner/locations/claim', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify({ locationPublicId }),
  });

export const uploadLocationMedia = async (
  accessToken: string,
  locationId: string,
  kind: MediaKind,
  file: File,
): Promise<LocationDetails> => {
  const formData = new FormData();
  formData.append('kind', kind);
  formData.append('file', file);

  return apiRequest<LocationDetails>(`owner/locations/${locationId}/media`, {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: formData,
  });
};

export const deleteLocationMedia = (
  accessToken: string,
  locationId: string,
  mediaId: string,
): Promise<{ success: true }> =>
  apiRequest<{ success: true }>(`owner/locations/${locationId}/media/${mediaId}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });

export { toSummary };
