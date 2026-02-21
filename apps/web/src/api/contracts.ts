export type LocationStatus = 'PENDING' | 'ACTIVE' | 'HIDDEN';
export type MediaKind = 'COVER' | 'GALLERY';
export type ReportTargetType = 'LOCATION' | 'REVIEW';
export type ReviewVisibilityStatus = 'VISIBLE' | 'HIDDEN';
export type EventType =
  | 'VIEW_LOCATION'
  | 'CLICK_LOCATION'
  | 'FAVORITE_ADD'
  | 'FAVORITE_REMOVE'
  | 'REVIEW_SUBMIT'
  | 'VERIFY_SUCCESS';
export type AppRole = 'USER' | 'OWNER' | 'ADMIN';

export interface LocationMedia {
  id: string;
  url: string;
  kind: MediaKind;
  createdAt: string;
}

export interface LocationSummary {
  id: string;
  publicId: string;
  name: string;
  category: string;
  addressText: string;
  lat: number;
  lng: number;
  tags: string[];
  averageRating: number;
  reviewCount: number;
  status: LocationStatus;
  coverUrl: string | null;
}

export interface LocationDetails extends LocationSummary {
  description: string | null;
  ownerUserId: string | null;
  createdAt: string;
  media: LocationMedia[];
  galleryUrls: string[];
}

export interface LocationReview {
  id: string;
  locationId: string;
  userId: string;
  authorLabel: string;
  rating: number;
  tags: string[];
  comment: string;
  verifiedAt: string;
  createdAt: string;
}

export interface LocationReviewsResponse extends PaginatedResponse<LocationReview> {
  summary: {
    averageRating: number;
    reviewCount: number;
  };
}

export interface CreateReviewInput {
  permitId: string;
  rating: number;
  tags: string[];
  comment: string;
}

export interface CreateReviewResponse {
  review: LocationReview;
  locationId: string;
  locationPublicId: string;
}

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
}

export interface CreateReportResponse {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  autoHidden: boolean;
  createdAt: string;
}

export interface ModerationQueueItem {
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  lastReportedAt: string;
  status: LocationStatus | ReviewVisibilityStatus | 'DELETED';
  location: {
    id: string;
    publicId: string;
    name: string;
    addressText: string;
    status: LocationStatus;
  } | null;
  review: {
    id: string;
    rating: number;
    status: ReviewVisibilityStatus;
    commentSnippet: string;
    locationId: string;
    locationPublicId: string;
    locationName: string;
  } | null;
}

export interface AdminOverview {
  totalReportsLast7Days: number;
  hiddenReviewsCount: number;
  hiddenLocationsCount: number;
  verifySuccessCount: number;
  moderationQueueTargets: number;
}

export interface OwnerAnalyticsTrendPoint {
  date: string;
  views: number;
  favoritesAdds: number;
  verifySuccess: number;
  reviewSubmit: number;
}

export interface OwnerAnalyticsResponse {
  totals: {
    views: number;
    favoritesAdds: number;
    verifiedReviews: number;
  };
  funnel: {
    verifySuccess: number;
    reviewSubmit: number;
    conversionRate: number;
  };
  trends: {
    last7Days: OwnerAnalyticsTrendPoint[];
    last30Days: OwnerAnalyticsTrendPoint[];
  };
  topLocations: Array<{
    locationId: string;
    publicId: string;
    name: string;
    views: number;
    verifiedReviews: number;
  }>;
}

export interface OwnerLocationAnalyticsResponse {
  location: {
    id: string;
    publicId: string;
    name: string;
  };
  totals: {
    views: number;
    favoritesAdds: number;
    verifiedReviews: number;
  };
  funnel: {
    verifySuccess: number;
    reviewSubmit: number;
    conversionRate: number;
  };
  trends: {
    last7Days: OwnerAnalyticsTrendPoint[];
    last30Days: OwnerAnalyticsTrendPoint[];
  };
}

export interface AdminUserListItem {
  id: string;
  email: string;
  role: AppRole;
  createdAt: string;
}

export type AdminUsersResponse = PaginatedResponse<AdminUserListItem>;

export interface PaginatedResponse<TItem> {
  items: TItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface RecommendationsRequestInput {
  lat: number;
  lng: number;
  sessionId?: string;
  limit?: number;
  category?: string;
  tags?: string[];
}

export interface RecommendationsResponse {
  items: LocationSummary[];
  source: 'ml' | 'fallback';
  modelVersion: string | null;
  fallbackReason: string | null;
}

export interface ListLocationsInput {
  page: number;
  pageSize: number;
  search?: string;
  category?: string;
}

export interface CreateLocationInput {
  name: string;
  description?: string;
  addressText: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
}

export interface UpdateLocationInput {
  name?: string;
  description?: string;
  addressText?: string;
  lat?: number;
  lng?: number;
  category?: string;
  tags?: string[];
  status?: LocationStatus;
}
