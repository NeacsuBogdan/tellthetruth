import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventType, LocationStatus, ReviewStatus } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface MockLocation {
  id: string;
  publicId: string;
  name: string;
  addressText: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
  status: LocationStatus;
  createdAt: Date;
}

interface MockMedia {
  locationId: string;
  kind: 'COVER' | 'GALLERY';
  url: string;
  createdAt: Date;
}

interface MockReview {
  locationId: string;
  rating: number;
  status: ReviewStatus;
}

interface MockEvent {
  locationId: string;
  eventType: EventType;
  userId: string | null;
  sessionId: string | null;
  createdAt: Date;
}

const createPrismaMock = () => {
  const locations: MockLocation[] = [];
  const media: MockMedia[] = [];
  const reviews: MockReview[] = [];
  const events: MockEvent[] = [];

  const prismaMock = {
    location: {
      findMany: jest.fn(
        async ({ where }: { where: { status: LocationStatus; category?: string } }) =>
          locations
            .filter(
              (location) =>
                location.status === where.status &&
                (where.category ? location.category === where.category : true),
            )
            .map((location) => ({
              ...location,
              media: media
                .filter(
                  (item) => item.locationId === location.id && item.kind === 'COVER',
                )
                .sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime())
                .slice(0, 1)
                .map((item) => ({ url: item.url })),
            })),
      ),
    },
    review: {
      groupBy: jest.fn(
        async ({
          where,
        }: {
          by: ['locationId'];
          where: { locationId: { in: string[] }; status: ReviewStatus };
          _avg: { rating: true };
          _count: { _all: true };
        }) => {
          const grouped = new Map<string, MockReview[]>();
          for (const review of reviews) {
            if (
              where.status === review.status &&
              where.locationId.in.includes(review.locationId)
            ) {
              const existing = grouped.get(review.locationId) ?? [];
              existing.push(review);
              grouped.set(review.locationId, existing);
            }
          }

          return Array.from(grouped.entries()).map(([locationId, locationReviews]) => ({
            locationId,
            _avg: {
              rating:
                locationReviews.reduce((sum, item) => sum + item.rating, 0) /
                locationReviews.length,
            },
            _count: {
              _all: locationReviews.length,
            },
          }));
        },
      ),
    },
    event: {
      groupBy: jest.fn(
        async ({
          where,
        }: {
          by: ['locationId', 'eventType'];
          where: { locationId: { in: string[] }; eventType: { in: EventType[] } };
          _count: { _all: true };
        }) => {
          const grouped = new Map<string, number>();
          for (const event of events) {
            if (
              where.locationId.in.includes(event.locationId) &&
              where.eventType.in.includes(event.eventType)
            ) {
              const key = `${event.locationId}:${event.eventType}`;
              grouped.set(key, (grouped.get(key) ?? 0) + 1);
            }
          }

          return Array.from(grouped.entries()).map(([key, count]) => {
            const [locationId, eventType] = key.split(':') as [string, EventType];
            return {
              locationId,
              eventType,
              _count: {
                _all: count,
              },
            };
          });
        },
      ),
      findMany: jest.fn(
        async ({
          where,
          take,
        }: {
          where: { OR?: Array<{ userId?: string; sessionId?: string }>; eventType: { in: EventType[] } };
          orderBy: { createdAt: 'desc' };
          take: number;
          select: {
            eventType: true;
            location: { select: { category: true; tags: true } };
          };
        }) => {
          const allowedTypes = new Set(where.eventType.in);
          const filters = where.OR ?? [];

          const matched = events
            .filter((event) => {
              if (!allowedTypes.has(event.eventType)) {
                return false;
              }

              if (filters.length === 0) {
                return false;
              }

              return filters.some(
                (item) =>
                  (item.userId && event.userId === item.userId) ||
                  (item.sessionId && event.sessionId === item.sessionId),
              );
            })
            .sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime())
            .slice(0, take);

          return matched.map((event) => {
            const location = locations.find((item) => item.id === event.locationId);
            if (!location) {
              throw new Error('Location missing for event');
            }

            return {
              eventType: event.eventType,
              location: {
                category: location.category,
                tags: location.tags,
              },
            };
          });
        },
      ),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      locations,
      media,
      reviews,
      events,
    },
  };
};

describe('Recommendations Integration', () => {
  let app: INestApplication;
  let stores: ReturnType<typeof createPrismaMock>['stores'];
  let originalFetch: typeof global.fetch;

  beforeEach(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_1234567890';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_1234567890';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL = '7d';
    process.env.ML_SERVICE_URL = 'http://localhost:8000';
    process.env.ML_REQUEST_TIMEOUT_MS = '1200';
    process.env.RECOMMENDATIONS_DEFAULT_LIMIT = '12';

    const { prismaMock, stores: dataStores } = createPrismaMock();
    stores = dataStores;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    originalFetch = global.fetch;
  });

  afterEach(async () => {
    global.fetch = originalFetch;
    if (app) {
      await app.close();
    }
  });

  it('returns ML-ranked recommendations when ML service responds', async () => {
    stores.locations.push(
      {
        id: 'location_1',
        publicId: 'ml-cafe-1',
        name: 'ML Cafe One',
        addressText: '1 AI Street',
        lat: 44.434,
        lng: 26.102,
        category: 'Cafe',
        tags: ['coffee', 'wifi'],
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
      },
      {
        id: 'location_2',
        publicId: 'ml-cafe-2',
        name: 'ML Cafe Two',
        addressText: '2 AI Street',
        lat: 44.435,
        lng: 26.103,
        category: 'Cafe',
        tags: ['coffee', 'brunch'],
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
      },
    );

    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        rankedLocationIds: ['location_2', 'location_1'],
        modelVersion: 'model_20260221_abcdef12',
      }),
    })) as unknown as typeof global.fetch;

    const response = await request(app.getHttpServer()).post('/api/recommendations').send({
      lat: 44.434,
      lng: 26.102,
      sessionId: 'session-ml-123',
      category: 'Cafe',
      tags: ['coffee'],
      limit: 5,
    });

    expect(response.status).toBe(200);
    expect(response.body.source).toBe('ml');
    expect(response.body.modelVersion).toBe('model_20260221_abcdef12');
    expect(response.body.fallbackReason).toBeNull();
    expect(response.body.items).toHaveLength(2);
    expect(response.body.items[0]?.id).toBe('location_2');
    expect(response.body.items[1]?.id).toBe('location_1');
  });

  it('falls back to rule-based ranking when ML is unavailable', async () => {
    stores.locations.push(
      {
        id: 'location_1',
        publicId: 'fallback-cafe-main',
        name: 'Fallback Cafe Main',
        addressText: '10 Center Road',
        lat: 44.4345,
        lng: 26.103,
        category: 'Cafe',
        tags: ['coffee', 'wifi'],
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
      },
      {
        id: 'location_2',
        publicId: 'fallback-cafe-side',
        name: 'Fallback Cafe Side',
        addressText: '12 Side Road',
        lat: 44.4409,
        lng: 26.111,
        category: 'Cafe',
        tags: ['coffee', 'quiet'],
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
      },
      {
        id: 'location_3',
        publicId: 'fallback-bar',
        name: 'Fallback Bar',
        addressText: '99 Night Road',
        lat: 44.5,
        lng: 26.2,
        category: 'Bar',
        tags: ['music'],
        status: LocationStatus.ACTIVE,
        createdAt: new Date(),
      },
    );

    stores.events.push(
      {
        locationId: 'location_1',
        eventType: EventType.VIEW_LOCATION,
        userId: null,
        sessionId: 'session-fallback-1',
        createdAt: new Date(Date.now() - 1000),
      },
      {
        locationId: 'location_1',
        eventType: EventType.FAVORITE_ADD,
        userId: null,
        sessionId: 'session-fallback-1',
        createdAt: new Date(Date.now() - 900),
      },
      {
        locationId: 'location_1',
        eventType: EventType.CLICK_LOCATION,
        userId: null,
        sessionId: 'session-fallback-1',
        createdAt: new Date(Date.now() - 800),
      },
      {
        locationId: 'location_2',
        eventType: EventType.VIEW_LOCATION,
        userId: null,
        sessionId: 'session-other',
        createdAt: new Date(Date.now() - 700),
      },
    );

    global.fetch = jest.fn(async () => {
      throw new Error('ML unavailable');
    }) as unknown as typeof global.fetch;

    const response = await request(app.getHttpServer()).post('/api/recommendations').send({
      lat: 44.4346,
      lng: 26.1029,
      sessionId: 'session-fallback-1',
      category: 'Cafe',
      tags: ['coffee'],
      limit: 5,
    });

    expect(response.status).toBe(200);
    expect(response.body.source).toBe('fallback');
    expect(response.body.modelVersion).toBeNull();
    expect(response.body.fallbackReason).toBe('ML service unavailable.');
    expect(response.body.items).toHaveLength(2);
    expect(response.body.items[0]?.id).toBe('location_1');
    expect(response.body.items.every((item: { category: string }) => item.category === 'Cafe')).toBe(true);
  });
});
