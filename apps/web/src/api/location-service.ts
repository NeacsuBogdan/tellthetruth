import { apiRequest, resolveApiAssetUrl } from './client';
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

const normalizeLocationDetails = (item: LocationDetails): LocationDetails => ({
  ...item,
  coverUrl: resolveApiAssetUrl(item.coverUrl),
  galleryUrls: item.galleryUrls
    .map((url) => resolveApiAssetUrl(url))
    .filter((url): url is string => Boolean(url)),
  media: item.media.map((mediaItem) => ({
    ...mediaItem,
    url: resolveApiAssetUrl(mediaItem.url) ?? mediaItem.url,
  })),
});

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
  apiRequest<PaginatedResponse<LocationDetails>>('locations', {
    query: {
      page: input.page,
      pageSize: input.pageSize,
      search: input.search,
      category: input.category,
    },
  }).then((response) => ({
    ...response,
    items: response.items.map((item) => toSummary(normalizeLocationDetails(item))),
  }));

export const getLocationDetails = (publicId: string): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`locations/${publicId}`).then(normalizeLocationDetails);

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
  }).then((response) => ({
    ...response,
    items: response.items.map((item) => ({
      ...item,
      coverUrl: resolveApiAssetUrl(item.coverUrl),
    })),
  }));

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
  }).then((response) => ({
    ...response,
    items: response.items.map(normalizeLocationDetails),
  }));

export const getOwnedLocation = (accessToken: string, id: string): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`owner/locations/${id}`, {
    headers: authHeaders(accessToken),
  }).then(normalizeLocationDetails);

export const createOwnedLocation = (
  accessToken: string,
  input: CreateLocationInput,
): Promise<LocationDetails> =>
  apiRequest<LocationDetails>('owner/locations', {
    method: 'POST',
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  }).then(normalizeLocationDetails);

export const updateOwnedLocation = (
  accessToken: string,
  id: string,
  input: UpdateLocationInput,
): Promise<LocationDetails> =>
  apiRequest<LocationDetails>(`owner/locations/${id}`, {
    method: 'PATCH',
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  }).then(normalizeLocationDetails);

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
  }).then(normalizeLocationDetails);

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
  }).then(normalizeLocationDetails);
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
