import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventType, LocationStatus, UserRole, type User } from '@prisma/client';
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
  name: string;
  ownerUserId: string | null;
  status: LocationStatus;
}

interface MockEvent {
  id: string;
  userId: string | null;
  sessionId: string | null;
  eventType: EventType;
  locationId: string;
  dedupeKey: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

const createPrismaMock = () => {
  const users: User[] = [];
  const refreshTokens: MockRefreshToken[] = [];
  const locations: MockLocation[] = [];
  const events: MockEvent[] = [];

  const prismaMock = {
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
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string; publicId?: string }; select?: unknown }) => {
          if (where.id) {
            return locations.find((item) => item.id === where.id) ?? null;
          }

          if (where.publicId) {
            return locations.find((item) => item.publicId === where.publicId) ?? null;
          }

          return null;
        },
      ),
      findMany: jest.fn(
        async ({
          where,
        }: {
          where?: {
            ownerUserId?: string;
          };
        }) => {
          return locations
            .filter((item) => {
              if (!where?.ownerUserId) {
                return true;
              }
              return item.ownerUserId === where.ownerUserId;
            })
            .map((item) => ({
              id: item.id,
              publicId: item.publicId,
              name: item.name,
              ownerUserId: item.ownerUserId,
            }));
        },
      ),
    },
    event: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            userId?: string | null;
            sessionId?: string | null;
            eventType: EventType;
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
            eventType: EventType;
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
      findMany: jest.fn(
        async ({
          where,
        }: {
          where: {
            locationId?: { in: string[] } | string;
            eventType?: { in: EventType[] };
          };
          select?: unknown;
        }) => {
          const allowedLocationIds =
            typeof where.locationId === 'string'
              ? [where.locationId]
              : where.locationId?.in ?? locations.map((item) => item.id);

          const allowedEventTypes = where.eventType?.in ?? Object.values(EventType);

          return events.filter(
            (item) =>
              allowedLocationIds.includes(item.locationId) &&
              allowedEventTypes.includes(item.eventType),
          );
        },
      ),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      users,
      locations,
      events,
    },
  };
};

describe('Events + Owner Analytics Integration', () => {
  let app: INestApplication;
  let stores: ReturnType<typeof createPrismaMock>['stores'];

  const registerAndLoginUser = async (email: string, role: UserRole = UserRole.USER) => {
    const password = 'StrongPass1234';

    await request(app.getHttpServer()).post('/api/auth/register').send({
      email,
      password,
    });

    const user = stores.users.find((item) => item.email === email);
    if (!user) {
      throw new Error('User registration failed');
    }

    user.role = role;

    const loginResponse = await request(app.getHttpServer()).post('/api/auth/login').send({
      email,
      password,
    });

    expect(loginResponse.status).toBe(200);
    return {
      accessToken: loginResponse.body.accessToken as string,
      userId: user.id,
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
    process.env.MODERATION_AUTO_HIDE_REPORTS_THRESHOLD = '3';
    process.env.UPLOADS_DIR = 'apps/api/uploads';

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
  });

  afterEach(async () => {
    await app.close();
  });

  it('captures deduplicated events and enforces anonymous session id', async () => {
    stores.locations.push({
      id: 'location_1',
      publicId: 'analytics-cafe-1',
      name: 'Analytics Cafe',
      ownerUserId: null,
      status: LocationStatus.ACTIVE,
    });

    const invalidAnonymous = await request(app.getHttpServer()).post('/api/events').send({
      eventType: 'VIEW_LOCATION',
      locationPublicId: 'analytics-cafe-1',
    });

    expect(invalidAnonymous.status).toBe(400);
    expect(invalidAnonymous.body.code).toBe('EVENT_SESSION_REQUIRED');

    const auth = await registerAndLoginUser('events_user@test.com');

    const first = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        eventType: 'VIEW_LOCATION',
        locationPublicId: 'analytics-cafe-1',
        sessionId: 'session-abc-123',
        dedupeKey: 'view:analytics-cafe-1:1',
      });

    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        eventType: 'VIEW_LOCATION',
        locationPublicId: 'analytics-cafe-1',
        sessionId: 'session-abc-123',
        dedupeKey: 'view:analytics-cafe-1:1',
      });

    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
    expect(stores.events).toHaveLength(1);
  });

  it('returns owner analytics totals trends funnel and top locations', async () => {
    const owner = await registerAndLoginUser('owner_analytics@test.com', UserRole.OWNER);

    stores.locations.push(
      {
        id: 'location_owner_1',
        publicId: 'owner-place-1',
        name: 'Owner Place One',
        ownerUserId: owner.userId,
        status: LocationStatus.ACTIVE,
      },
      {
        id: 'location_owner_2',
        publicId: 'owner-place-2',
        name: 'Owner Place Two',
        ownerUserId: owner.userId,
        status: LocationStatus.ACTIVE,
      },
      {
        id: 'location_other',
        publicId: 'other-place',
        name: 'Other Place',
        ownerUserId: 'different-owner',
        status: LocationStatus.ACTIVE,
      },
    );

    const now = Date.now();
    stores.events.push(
      {
        id: 'event_1',
        userId: owner.userId,
        sessionId: 'session-owner',
        eventType: EventType.VIEW_LOCATION,
        locationId: 'location_owner_1',
        dedupeKey: null,
        metadata: null,
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        id: 'event_2',
        userId: owner.userId,
        sessionId: 'session-owner',
        eventType: EventType.FAVORITE_ADD,
        locationId: 'location_owner_1',
        dedupeKey: null,
        metadata: null,
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        id: 'event_3',
        userId: owner.userId,
        sessionId: 'session-owner',
        eventType: EventType.VERIFY_SUCCESS,
        locationId: 'location_owner_1',
        dedupeKey: null,
        metadata: { source: 'server' },
        createdAt: new Date(now - 24 * 60 * 60 * 1000),
      },
      {
        id: 'event_4',
        userId: owner.userId,
        sessionId: 'session-owner',
        eventType: EventType.REVIEW_SUBMIT,
        locationId: 'location_owner_1',
        dedupeKey: null,
        metadata: { source: 'server' },
        createdAt: new Date(now - 24 * 60 * 60 * 1000),
      },
      {
        id: 'event_5',
        userId: owner.userId,
        sessionId: 'session-owner',
        eventType: EventType.VIEW_LOCATION,
        locationId: 'location_owner_2',
        dedupeKey: null,
        metadata: null,
        createdAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
      },
      {
        id: 'event_6',
        userId: 'other-user',
        sessionId: 'session-other',
        eventType: EventType.REVIEW_SUBMIT,
        locationId: 'location_other',
        dedupeKey: null,
        metadata: null,
        createdAt: new Date(now),
      },
    );

    const ownerAnalyticsResponse = await request(app.getHttpServer())
      .get('/api/owner/analytics')
      .set('Authorization', `Bearer ${owner.accessToken}`);

    expect(ownerAnalyticsResponse.status).toBe(200);
    expect(ownerAnalyticsResponse.body.totals.views).toBe(2);
    expect(ownerAnalyticsResponse.body.totals.favoritesAdds).toBe(1);
    expect(ownerAnalyticsResponse.body.totals.verifiedReviews).toBe(1);
    expect(ownerAnalyticsResponse.body.funnel.verifySuccess).toBe(1);
    expect(ownerAnalyticsResponse.body.funnel.reviewSubmit).toBe(1);
    expect(ownerAnalyticsResponse.body.funnel.conversionRate).toBe(100);
    expect(ownerAnalyticsResponse.body.trends.last7Days).toHaveLength(7);
    expect(ownerAnalyticsResponse.body.trends.last30Days).toHaveLength(30);
    expect(ownerAnalyticsResponse.body.topLocations[0]?.locationId).toBe('location_owner_1');

    const locationAnalyticsResponse = await request(app.getHttpServer())
      .get('/api/owner/locations/location_owner_1/analytics')
      .set('Authorization', `Bearer ${owner.accessToken}`);

    expect(locationAnalyticsResponse.status).toBe(200);
    expect(locationAnalyticsResponse.body.location.id).toBe('location_owner_1');
    expect(locationAnalyticsResponse.body.totals.views).toBe(1);
    expect(locationAnalyticsResponse.body.totals.verifiedReviews).toBe(1);
    expect(locationAnalyticsResponse.body.funnel.conversionRate).toBe(100);
  });
});

