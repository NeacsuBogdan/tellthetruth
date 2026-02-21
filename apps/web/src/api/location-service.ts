import type {
  ListLocationsInput,
  LocationDetails,
  LocationSummary,
  PaginatedResponse,
} from './contracts';

const LOCATION_FIXTURES: LocationDetails[] = [
  {
    id: 'loc_1',
    publicId: 'central-brew',
    name: 'Central Brew Roastery',
    description:
      'Specialty coffee and breakfast with bright interior seating and verified owner updates.',
    category: 'Cafe',
    addressText: '12 Main St, Bucharest',
    lat: 44.4358,
    lng: 26.0968,
    tags: ['coffee', 'breakfast', 'wifi'],
    averageRating: 4.7,
    reviewCount: 126,
  },
  {
    id: 'loc_2',
    publicId: 'urban-kitchen',
    name: 'Urban Kitchen House',
    description:
      'Modern bistro focused on seasonal menus, quick service, and clear allergen labels.',
    category: 'Restaurant',
    addressText: '31 Calea Victoriei, Bucharest',
    lat: 44.4419,
    lng: 26.0985,
    tags: ['lunch', 'dinner', 'family'],
    averageRating: 4.5,
    reviewCount: 88,
  },
  {
    id: 'loc_3',
    publicId: 'river-garden',
    name: 'River Garden Terrace',
    description:
      'Relaxed terrace by the river with live acoustic evenings and local craft drinks.',
    category: 'Bar',
    addressText: '95 Splaiul Unirii, Bucharest',
    lat: 44.4209,
    lng: 26.121,
    tags: ['terrace', 'cocktails', 'music'],
    averageRating: 4.4,
    reviewCount: 64,
  },
  {
    id: 'loc_4',
    publicId: 'north-market-hall',
    name: 'North Market Hall',
    description:
      'Indoor market with artisan food stalls, handmade goods, and easy public transit access.',
    category: 'Market',
    addressText: '22 Aviatorilor Blvd, Bucharest',
    lat: 44.4688,
    lng: 26.0781,
    tags: ['local', 'craft', 'weekend'],
    averageRating: 4.6,
    reviewCount: 149,
  },
  {
    id: 'loc_5',
    publicId: 'studio-cinema',
    name: 'Studio Cinema One',
    description:
      'Independent cinema screening curated classics and new festival selections.',
    category: 'Entertainment',
    addressText: '14 Regina Elisabeta Blvd, Bucharest',
    lat: 44.4324,
    lng: 26.1027,
    tags: ['cinema', 'culture', 'night'],
    averageRating: 4.8,
    reviewCount: 213,
  },
  {
    id: 'loc_6',
    publicId: 'pulse-fitness-hub',
    name: 'Pulse Fitness Hub',
    description:
      'Hybrid gym and recovery space with trainer-led sessions and modern equipment.',
    category: 'Fitness',
    addressText: '4 Barbu Vacarescu, Bucharest',
    lat: 44.4634,
    lng: 26.1063,
    tags: ['gym', 'health', 'classes'],
    averageRating: 4.3,
    reviewCount: 57,
  },
];

const simulatedDelay = (delayMs = 500): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, delayMs);
  });

const normalize = (value: string): string => value.trim().toLowerCase();

export async function listLocations(input: ListLocationsInput): Promise<PaginatedResponse<LocationSummary>> {
  await simulatedDelay(450);

  const query = normalize(input.search ?? '');
  if (query === 'error') {
    throw new Error('Failed to load locations. Type a different query or retry.');
  }

  const filtered = LOCATION_FIXTURES.filter((location) => {
    const inCategory =
      !input.category || input.category === 'all' || location.category === input.category;
    if (!inCategory) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      normalize(location.name).includes(query) ||
      normalize(location.addressText).includes(query) ||
      location.tags.some((tag) => normalize(tag).includes(query))
    );
  });

  const start = (input.page - 1) * input.pageSize;
  const items = filtered.slice(start, start + input.pageSize);

  return {
    items,
    page: input.page,
    pageSize: input.pageSize,
    total: filtered.length,
  };
}

export async function getLocationDetails(publicId: string): Promise<LocationDetails | null> {
  await simulatedDelay(550);

  if (publicId === 'error') {
    throw new Error('Location details are temporarily unavailable.');
  }

  return LOCATION_FIXTURES.find((location) => location.publicId === publicId) ?? null;
}

export async function listRecommendations(): Promise<LocationSummary[]> {
  await simulatedDelay(500);

  return [...LOCATION_FIXTURES]
    .sort((a, b) => b.averageRating * b.reviewCount - a.averageRating * a.reviewCount)
    .slice(0, 4);
}
