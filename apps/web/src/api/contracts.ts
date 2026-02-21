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
}

export interface LocationDetails extends LocationSummary {
  description: string;
}

export interface PaginatedResponse<TItem> {
  items: TItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ListLocationsInput {
  page: number;
  pageSize: number;
  search?: string;
  category?: string;
}
