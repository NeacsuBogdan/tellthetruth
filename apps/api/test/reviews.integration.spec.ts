import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LocationStatus, ReviewStatus, UserRole, type User } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface MockRefreshToken {
  tokenHash: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

interface MockLocation {
  id: string;
  publicId: string;
  status: LocationStatus;
}

interface MockReviewPermit {
  id: string;
  userId: string;
  locationId: string;
  issuedAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  method: 'GPS' | 'GPS_PIN';
}

interface MockReview {
  id: string;
  locationId: string;
  userId: string;
  rating: number;
  tags: string[];
  comment: string;
  verifiedAt: Date;
  createdAt: Date;
  status: ReviewStatus;
}

interface MockEvent {
  id: string;
  userId: string | null;
  sessionId: string | null;
  eventType: 'VIEW_LOCATION' | 'CLICK_LOCATION' | 'FAVORITE_ADD' | 'FAVORITE_REMOVE' | 'REVIEW_SUBMIT' | 'VERIFY_SUCCESS';
  locationId: string;
  dedupeKey: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

const createValidComment = () =>
  'The coffee quality was consistent, staff were attentive, tables stayed clean, and the noise level remained comfortable for a long remote-work session with two colleagues.';

const createPrismaMock = () => {
  const users: User[] = [];
  const refreshTokens: MockRefreshToken[] = [];
  const locations: MockLocation[] = [];
  const reviewPermits: MockReviewPermit[] = [];
  const reviews: MockReview[] = [];
  const events: MockEvent[] = [];

  const prismaMock = {
    $transaction: jest.fn(async (operations: Promise<unknown>[]) => Promise.all(operations)),
    user: {
      findUnique: jest.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.id) {
          return users.find((item) => item.id === where.id) ?? null;
        }
        if (where.email) {
          return users.find((item) => item.email === where.email) ?? null;
        }
        return null;
      }),
      create: jest.fn(
        async ({
          data,
        }: {
          data: { email: string; passwordHash: string; role: UserRole };
        }): Promise<User> => {
          const user: User = {
            id: `user_${users.length + 1}`,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            createdAt: new Date(),
          };
          users.push(user);
          return user;
        },
      ),
    },
    refreshToken: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: { tokenHash: string; userId: string; expiresAt: Date };
        }) => {
          refreshTokens.push({
            tokenHash: data.tokenHash,
            userId: data.userId,
            expiresAt: data.expiresAt,
            revokedAt: null,
            createdAt: new Date(),
          });
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { tokenHash: string } }) => {
        return refreshTokens.find((item) => item.tokenHash === where.tokenHash) ?? null;
      }),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { tokenHash: string; revokedAt: null };
          data: { revokedAt: Date };
        }) => {
          let count = 0;
          refreshTokens.forEach((item) => {
            if (item.tokenHash === where.tokenHash && item.revokedAt === where.revokedAt) {
              item.revokedAt = data.revokedAt;
              count += 1;
            }
          });
          return { count };
        },
      ),
    },
    location: {
      findFirst: jest.fn(
        async ({ where }: { where: { publicId?: string; status?: LocationStatus } }) => {
          return (
            locations.find(
              (item) =>
                (where.publicId ? item.publicId === where.publicId : true) &&
                (where.status ? item.status === where.status : true),
            ) ?? null
          );
        },
      ),
    },
    reviewPermit: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const permit = reviewPermits.find((item) => item.id === where.id);
        if (!permit) {
          return null;
        }

        const location = locations.find((item) => item.id === permit.locationId);
        if (!location) {
          return null;
        }

        return {
          ...permit,
          location,
        };
      }),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: {
            id: string;
            userId: string;
            usedAt: null;
            expiresAt: { gt: Date };
          };
          data: { usedAt: Date };
        }) => {
          const permit = reviewPermits.find(
            (item) =>
              item.id === where.id &&
              item.userId === where.userId &&
              item.usedAt === where.usedAt &&
              item.expiresAt > where.expiresAt.gt,
          );

          if (!permit) {
            return { count: 0 };
          }

          permit.usedAt = data.usedAt;
          return { count: 1 };
        },
      ),
    },
    review: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            userId: string;
            locationId: string;
            rating: number;
            tags: string[];
            comment: string;
            verifiedAt: Date;
            status: ReviewStatus;
          };
        }) => {
          const review: MockReview = {
            id: `review_${reviews.length + 1}`,
            userId: data.userId,
            locationId: data.locationId,
            rating: data.rating,
            tags: data.tags,
            comment: data.comment,
            verifiedAt: data.verifiedAt,
            createdAt: new Date(),
            status: data.status,
          };

          reviews.push(review);
          return {
            ...review,
            user: {
              id: review.userId,
            },
          };
        },
      ),
      findMany: jest.fn(
        async ({
          where,
          skip,
          take,
        }: {
          where: { locationId: string; status: ReviewStatus };
          skip: number;
          take: number;
        }) => {
          return reviews
            .filter((item) => item.locationId === where.locationId && item.status === where.status)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(skip, skip + take)
            .map((item) => ({
              ...item,
              user: {
                id: item.userId,
              },
            }));
        },
      ),
      count: jest.fn(async ({ where }: { where: { locationId: string; status: ReviewStatus } }) => {
        return reviews.filter(
          (item) => item.locationId === where.locationId && item.status === where.status,
        ).length;
      }),
      aggregate: jest.fn(
        async ({ where }: { where: { locationId: string; status: ReviewStatus } }) => {
          const visible = reviews.filter(
            (item) => item.locationId === where.locationId && item.status === where.status,
          );

          const reviewCount = visible.length;
          const averageRating =
            reviewCount === 0
              ? null
              : visible.reduce((sum, item) => sum + item.rating, 0) / reviewCount;

          return {
            _avg: {
              rating: averageRating,
            },
            _count: {
              _all: reviewCount,
            },
          };
        },
      ),
      groupBy: jest.fn(async () => []),
    },
    event: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            userId?: string | null;
            sessionId?: string | null;
            eventType: MockEvent['eventType'];
            locationId: string;
            dedupeKey?: string | null;
            metadata?: Record<string, unknown>;
          };
        }) => {
          const event: MockEvent = {
            id: `event_${events.length + 1}`,
            userId: data.userId ?? null,
            sessionId: data.sessionId ?? null,
            eventType: data.eventType,
            locationId: data.locationId,
            dedupeKey: data.dedupeKey ?? null,
            metadata: data.metadata ?? null,
            createdAt: new Date(),
          };

          events.push(event);
          return event;
        },
      ),
      upsert: jest.fn(
        async ({
          where,
          create,
        }: {
          where: { dedupeKey: string };
          update: Record<string, never>;
          create: {
            userId?: string | null;
            sessionId?: string | null;
            eventType: MockEvent['eventType'];
            locationId: string;
            dedupeKey?: string | null;
            metadata?: Record<string, unknown>;
          };
        }) => {
          const existing = events.find((item) => item.dedupeKey === where.dedupeKey);
          if (existing) {
            return existing;
          }

          const event: MockEvent = {
            id: `event_${events.length + 1}`,
            userId: create.userId ?? null,
            sessionId: create.sessionId ?? null,
            eventType: create.eventType,
            locationId: create.locationId,
            dedupeKey: create.dedupeKey ?? null,
            metadata: create.metadata ?? null,
            createdAt: new Date(),
          };
          events.push(event);
          return event;
        },
      ),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      users,
      locations,
      reviewPermits,
      reviews,
      events,
    },
  };
};

describe('Reviews Integration', () => {
  let app: INestApplication;
  let stores: ReturnType<typeof createPrismaMock>['stores'];

  const registerAndLoginUser = async (email: string) => {
    const password = 'StrongPass1234';

    await request(app.getHttpServer()).post('/api/auth/register').send({
      email,
      password,
    });

    const loginResponse = await request(app.getHttpServer()).post('/api/auth/login').send({
      email,
      password,
    });

    expect(loginResponse.status).toBe(200);
    return {
      accessToken: loginResponse.body.accessToken as string,
      userId: stores.users.find((item) => item.email === email)?.id ?? '',
    };
  };

  beforeEach(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_1234567890';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_1234567890';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL = '7d';
    process.env.VERIFICATION_CHALLENGE_TTL_SECONDS = '120';
    process.env.VERIFICATION_PERMIT_TTL_SECONDS = '600';
    process.env.VERIFICATION_MAX_DISTANCE_METERS = '150';
    process.env.VERIFICATION_PIN_FALLBACK_MAX_DISTANCE_METERS = '1000';
    process.env.UPLOADS_DIR = 'apps/api/uploads';

    const { prismaMock, stores: dataStores } = createPrismaMock();
    stores = dataStores;

    stores.locations.push({
      id: 'location_1',
      publicId: 'review-test-location',
      status: LocationStatus.ACTIVE,
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates a verified review and blocks permit reuse', async () => {
    const auth = await registerAndLoginUser('reviews1@test.com');

    stores.reviewPermits.push({
      id: 'permit_1',
      userId: auth.userId,
      locationId: 'location_1',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      method: 'GPS',
    });

    const createResponse = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        permitId: 'permit_1',
        rating: 5,
        tags: ['coffee', 'service'],
        comment: createValidComment(),
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.review.rating).toBe(5);
    expect(stores.reviews).toHaveLength(1);
    expect(stores.reviewPermits[0]?.usedAt).toBeInstanceOf(Date);

    const reuseResponse = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        permitId: 'permit_1',
        rating: 4,
        tags: ['revisit'],
        comment: createValidComment(),
      });

    expect(reuseResponse.status).toBe(409);
    expect(reuseResponse.body.code).toBe('REVIEW_PERMIT_INVALID');
  });

  it('rejects expired permit', async () => {
    const auth = await registerAndLoginUser('reviews2@test.com');

    stores.reviewPermits.push({
      id: 'permit_2',
      userId: auth.userId,
      locationId: 'location_1',
      issuedAt: new Date(Date.now() - 20 * 60 * 1000),
      expiresAt: new Date(Date.now() - 10 * 1000),
      usedAt: null,
      method: 'GPS',
    });

    const response = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        permitId: 'permit_2',
        rating: 4,
        tags: ['cozy'],
        comment: createValidComment(),
      });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('REVIEW_PERMIT_INVALID');
  });

  it('rejects permit owned by another user', async () => {
    const author = await registerAndLoginUser('reviews3@test.com');
    const intruder = await registerAndLoginUser('reviews4@test.com');

    stores.reviewPermits.push({
      id: 'permit_3',
      userId: author.userId,
      locationId: 'location_1',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      method: 'GPS',
    });

    const response = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${intruder.accessToken}`)
      .send({
        permitId: 'permit_3',
        rating: 4,
        tags: ['quiet'],
        comment: createValidComment(),
      });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('REVIEW_PERMIT_FORBIDDEN');
  });

  it('returns validation details for low-quality comments', async () => {
    const auth = await registerAndLoginUser('reviews5@test.com');

    stores.reviewPermits.push({
      id: 'permit_4',
      userId: auth.userId,
      locationId: 'location_1',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      method: 'GPS',
    });

    const response = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        permitId: 'permit_4',
        rating: 4,
        tags: ['ok'],
        comment: 'good place',
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: 'Comment must be at least 80 characters long.' }),
        expect.objectContaining({ message: 'Comment must include at least 12 words.' }),
      ]),
    );
  });

  it('lists paginated visible reviews and summary', async () => {
    const auth = await registerAndLoginUser('reviews6@test.com');

    stores.reviewPermits.push({
      id: 'permit_5',
      userId: auth.userId,
      locationId: 'location_1',
      issuedAt: new Date(),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      method: 'GPS',
    });

    stores.reviews.push(
      {
        id: 'review_visible_1',
        locationId: 'location_1',
        userId: auth.userId,
        rating: 5,
        tags: ['coffee'],
        comment: createValidComment(),
        verifiedAt: new Date(),
        createdAt: new Date(Date.now() - 60_000),
        status: ReviewStatus.VISIBLE,
      },
      {
        id: 'review_visible_2',
        locationId: 'location_1',
        userId: auth.userId,
        rating: 3,
        tags: ['service'],
        comment: createValidComment(),
        verifiedAt: new Date(),
        createdAt: new Date(Date.now() - 30_000),
        status: ReviewStatus.VISIBLE,
      },
      {
        id: 'review_hidden',
        locationId: 'location_1',
        userId: auth.userId,
        rating: 1,
        tags: ['hidden'],
        comment: createValidComment(),
        verifiedAt: new Date(),
        createdAt: new Date(Date.now() - 10_000),
        status: ReviewStatus.HIDDEN,
      },
    );

    const response = await request(app.getHttpServer()).get('/api/locations/review-test-location/reviews').query({
      page: 1,
      pageSize: 1,
    });

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.total).toBe(2);
    expect(response.body.summary.reviewCount).toBe(2);
    expect(response.body.summary.averageRating).toBeCloseTo(4, 5);
  });
});
