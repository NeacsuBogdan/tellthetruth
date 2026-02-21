import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LocationStatus, UserRole, type User } from '@prisma/client';
import * as argon2 from 'argon2';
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
  description: string | null;
  addressText: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
  status: LocationStatus;
  createdAt: Date;
  ownerUserId: string | null;
}

interface MockVerificationSettings {
  locationId: string;
  pinModeEnabled: boolean;
  currentPinHash: string | null;
  pinRotatesAt: Date | null;
  updatedAt: Date;
}

interface MockVerificationChallenge {
  id: string;
  locationId: string;
  nonce: string;
  expiresAt: Date;
  createdAt: Date;
}

interface MockReviewPermit {
  id: string;
  userId: string;
  locationId: string;
  method: 'GPS' | 'GPS_PIN';
  issuedAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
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

const createPrismaMock = () => {
  const users: User[] = [];
  const refreshTokens: MockRefreshToken[] = [];
  const locations: MockLocation[] = [];
  const verificationSettings: MockVerificationSettings[] = [];
  const verificationChallenges: MockVerificationChallenge[] = [];
  const reviewPermits: MockReviewPermit[] = [];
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
      findFirst: jest.fn(
        async ({ where }: { where: { publicId: string; status: LocationStatus } }) =>
          locations.find((item) => item.publicId === where.publicId && item.status === where.status) ?? null,
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return locations.find((item) => item.id === where.id) ?? null;
      }),
    },
    locationVerificationSettings: {
      findUnique: jest.fn(async ({ where }: { where: { locationId: string } }) => {
        return verificationSettings.find((item) => item.locationId === where.locationId) ?? null;
      }),
      create: jest.fn(
        async ({
          data,
        }: {
          data: { locationId: string; pinModeEnabled: boolean };
        }) => {
          const created: MockVerificationSettings = {
            locationId: data.locationId,
            pinModeEnabled: data.pinModeEnabled,
            currentPinHash: null,
            pinRotatesAt: null,
            updatedAt: new Date(),
          };
          verificationSettings.push(created);
          return created;
        },
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { locationId: string };
          data: Partial<MockVerificationSettings>;
        }) => {
          const setting = verificationSettings.find((item) => item.locationId === where.locationId);
          if (!setting) {
            throw new Error('Settings not found');
          }
          Object.assign(setting, data, { updatedAt: new Date() });
          return setting;
        },
      ),
    },
    verificationChallenge: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: { locationId: string; nonce: string; expiresAt: Date };
        }) => {
          const challenge: MockVerificationChallenge = {
            id: `challenge_${verificationChallenges.length + 1}`,
            locationId: data.locationId,
            nonce: data.nonce,
            expiresAt: data.expiresAt,
            createdAt: new Date(),
          };
          verificationChallenges.push(challenge);
          return challenge;
        },
      ),
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) => {
          const challenge = verificationChallenges.find((item) => item.id === where.id);
          if (!challenge) {
            return null;
          }

          const location = locations.find((item) => item.id === challenge.locationId);
          if (!location) {
            return null;
          }

          const settings =
            verificationSettings.find((item) => item.locationId === location.id) ?? null;

          return {
            ...challenge,
            location: {
              ...location,
              verificationSettings: settings,
            },
          };
        },
      ),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const index = verificationChallenges.findIndex((item) => item.id === where.id);
        if (index >= 0) {
          verificationChallenges.splice(index, 1);
        }
      }),
    },
    reviewPermit: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: { userId: string; locationId: string; expiresAt: Date; method: 'GPS' | 'GPS_PIN' };
        }) => {
          const permit: MockReviewPermit = {
            id: `permit_${reviewPermits.length + 1}`,
            userId: data.userId,
            locationId: data.locationId,
            method: data.method,
            issuedAt: new Date(),
            expiresAt: data.expiresAt,
            usedAt: null,
          };
          reviewPermits.push(permit);
          return permit;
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
      verificationSettings,
      verificationChallenges,
      reviewPermits,
      events,
    },
  };
};

describe('Verification Integration', () => {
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
    return loginResponse.body.accessToken as string;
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
      publicId: 'central-brew-verify',
      name: 'Central Brew',
      description: 'Verification test location',
      addressText: '12 Main St',
      lat: 44.4358,
      lng: 26.0968,
      category: 'Cafe',
      tags: ['coffee'],
      status: LocationStatus.ACTIVE,
      createdAt: new Date(),
      ownerUserId: null,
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

  it('issues GPS verification permit when user is nearby', async () => {
    const accessToken = await registerAndLoginUser('verify_near@test.com');

    const challengeResponse = await request(app.getHttpServer())
      .post('/api/verification/challenge')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationPublicId: 'central-brew-verify',
      });

    expect(challengeResponse.status).toBe(201);
    expect(challengeResponse.body.challengeId).toBeDefined();

    const permitResponse = await request(app.getHttpServer())
      .post('/api/verification/permit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        challengeId: challengeResponse.body.challengeId,
        userLat: 44.4359,
        userLng: 26.0969,
      });

    expect(permitResponse.status).toBe(201);
    expect(permitResponse.body.method).toBe('GPS');
    expect(permitResponse.body.permitId).toBeDefined();
    expect(stores.reviewPermits).toHaveLength(1);
  });

  it('fails permit when user is too far and pin fallback is disabled', async () => {
    const accessToken = await registerAndLoginUser('verify_far@test.com');

    const challengeResponse = await request(app.getHttpServer())
      .post('/api/verification/challenge')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationPublicId: 'central-brew-verify',
      });

    const permitResponse = await request(app.getHttpServer())
      .post('/api/verification/permit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        challengeId: challengeResponse.body.challengeId,
        userLat: 44.4402,
        userLng: 26.1034,
      });

    expect(permitResponse.status).toBe(400);
    expect(permitResponse.body.code).toBe('VERIFICATION_TOO_FAR');
  });

  it('issues GPS+PIN permit when far but valid pin fallback is enabled', async () => {
    const accessToken = await registerAndLoginUser('verify_pin@test.com');
    const pinHash = await argon2.hash('123456');

    stores.verificationSettings.push({
      locationId: 'location_1',
      pinModeEnabled: true,
      currentPinHash: pinHash,
      pinRotatesAt: new Date(Date.now() + 3600_000),
      updatedAt: new Date(),
    });

    const challengeResponse = await request(app.getHttpServer())
      .post('/api/verification/challenge')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationPublicId: 'central-brew-verify',
      });

    const permitResponse = await request(app.getHttpServer())
      .post('/api/verification/permit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        challengeId: challengeResponse.body.challengeId,
        userLat: 44.4402,
        userLng: 26.1034,
        pin: '123456',
      });

    expect(permitResponse.status).toBe(201);
    expect(permitResponse.body.method).toBe('GPS+PIN');
    expect(stores.reviewPermits[0]?.method).toBe('GPS_PIN');
  });
});
