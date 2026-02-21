import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  LocationStatus,
  ReportTargetType,
  ReviewStatus,
  UserRole,
  type User,
} from '@prisma/client';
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
  addressText: string;
  status: LocationStatus;
}

interface MockReview {
  id: string;
  locationId: string;
  userId: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: Date;
}

interface MockReport {
  id: string;
  reporterUserId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  createdAt: Date;
}

interface MockModerationAuditLog {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  actionType: 'AUTO_HIDE' | 'ADMIN_HIDE' | 'ADMIN_UNHIDE' | 'ADMIN_DELETE';
  reason: string | null;
  actorUserId: string | null;
  createdAt: Date;
}

interface MockReviewPermit {
  id: string;
}

const createPrismaMock = () => {
  const users: User[] = [];
  const refreshTokens: MockRefreshToken[] = [];
  const locations: MockLocation[] = [];
  const reviews: MockReview[] = [];
  const reports: MockReport[] = [];
  const moderationAuditLogs: MockModerationAuditLog[] = [];
  const reviewPermits: MockReviewPermit[] = [];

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
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return locations.find((item) => item.id === where.id) ?? null;
      }),
      findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) => {
        return locations
          .filter((item) => where.id.in.includes(item.id))
          .map((item) => ({
            id: item.id,
            publicId: item.publicId,
            name: item.name,
            addressText: item.addressText,
            status: item.status,
          }));
      }),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; status?: { not: LocationStatus } };
          data: { status: LocationStatus };
        }) => {
          const location = locations.find((item) => item.id === where.id);
          if (!location) {
            return { count: 0 };
          }
          if (where.status?.not && location.status === where.status.not) {
            return { count: 0 };
          }
          location.status = data.status;
          return { count: 1 };
        },
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: { status: LocationStatus } }) => {
          const location = locations.find((item) => item.id === where.id);
          if (!location) {
            throw new Error('Location not found');
          }
          location.status = data.status;
          return location;
        },
      ),
      count: jest.fn(async ({ where }: { where?: { status?: LocationStatus } }) => {
        if (!where?.status) {
          return locations.length;
        }
        return locations.filter((item) => item.status === where.status).length;
      }),
    },
    review: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return reviews.find((item) => item.id === where.id) ?? null;
      }),
      findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) => {
        return reviews
          .filter((item) => where.id.in.includes(item.id))
          .map((item) => {
            const location = locations.find((locationItem) => locationItem.id === item.locationId);
            if (!location) {
              throw new Error('Location not found');
            }
            return {
              id: item.id,
              rating: item.rating,
              status: item.status,
              comment: item.comment,
              location: {
                id: location.id,
                publicId: location.publicId,
                name: location.name,
              },
            };
          });
      }),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; status?: { not: ReviewStatus } };
          data: { status: ReviewStatus };
        }) => {
          const review = reviews.find((item) => item.id === where.id);
          if (!review) {
            return { count: 0 };
          }
          if (where.status?.not && review.status === where.status.not) {
            return { count: 0 };
          }
          review.status = data.status;
          return { count: 1 };
        },
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: { status: ReviewStatus } }) => {
          const review = reviews.find((item) => item.id === where.id);
          if (!review) {
            throw new Error('Review not found');
          }
          review.status = data.status;
          return review;
        },
      ),
      deleteMany: jest.fn(async ({ where }: { where: { id: string } }) => {
        const index = reviews.findIndex((item) => item.id === where.id);
        if (index < 0) {
          return { count: 0 };
        }
        reviews.splice(index, 1);
        return { count: 1 };
      }),
      count: jest.fn(async ({ where }: { where?: { status?: ReviewStatus } }) => {
        if (!where?.status) {
          return reviews.length;
        }
        return reviews.filter((item) => item.status === where.status).length;
      }),
      groupBy: jest.fn(async () => []),
    },
    report: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            reporterUserId: string;
            targetType: ReportTargetType;
            targetId: string;
            reason: string;
          };
        }) => {
          const exists = reports.some(
            (item) =>
              item.reporterUserId === data.reporterUserId &&
              item.targetType === data.targetType &&
              item.targetId === data.targetId,
          );

          if (exists) {
            throw { code: 'P2002' };
          }

          const report: MockReport = {
            id: `report_${reports.length + 1}`,
            reporterUserId: data.reporterUserId,
            targetType: data.targetType,
            targetId: data.targetId,
            reason: data.reason,
            createdAt: new Date(),
          };
          reports.push(report);
          return report;
        },
      ),
      count: jest.fn(
        async ({
          where,
        }: {
          where?: {
            targetType?: ReportTargetType;
            targetId?: string;
            createdAt?: { gte: Date };
          };
        }) => {
          return reports.filter((item) => {
            if (where?.targetType && item.targetType !== where.targetType) {
              return false;
            }
            if (where?.targetId && item.targetId !== where.targetId) {
              return false;
            }
            if (where?.createdAt?.gte && item.createdAt < where.createdAt.gte) {
              return false;
            }
            return true;
          }).length;
        },
      ),
      groupBy: jest.fn(
        async ({ where }: { where?: { targetType?: ReportTargetType } }) => {
          const filtered = where?.targetType
            ? reports.filter((item) => item.targetType === where.targetType)
            : [...reports];

          const map = new Map<
            string,
            {
              targetType: ReportTargetType;
              targetId: string;
              count: number;
              maxCreatedAt: Date;
            }
          >();

          filtered.forEach((item) => {
            const key = `${item.targetType}:${item.targetId}`;
            const existing = map.get(key);
            if (!existing) {
              map.set(key, {
                targetType: item.targetType,
                targetId: item.targetId,
                count: 1,
                maxCreatedAt: item.createdAt,
              });
              return;
            }
            existing.count += 1;
            if (item.createdAt > existing.maxCreatedAt) {
              existing.maxCreatedAt = item.createdAt;
            }
          });

          return Array.from(map.values())
            .sort((a, b) => b.maxCreatedAt.getTime() - a.maxCreatedAt.getTime())
            .map((item) => ({
              targetType: item.targetType,
              targetId: item.targetId,
              _count: {
                _all: item.count,
              },
              _max: {
                createdAt: item.maxCreatedAt,
              },
            }));
        },
      ),
    },
    moderationAuditLog: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: {
            targetType: ReportTargetType;
            targetId: string;
            actionType: 'AUTO_HIDE' | 'ADMIN_HIDE' | 'ADMIN_UNHIDE' | 'ADMIN_DELETE';
            reason?: string;
            actorUserId?: string;
          };
        }) => {
          moderationAuditLogs.push({
            id: `audit_${moderationAuditLogs.length + 1}`,
            targetType: data.targetType,
            targetId: data.targetId,
            actionType: data.actionType,
            reason: data.reason ?? null,
            actorUserId: data.actorUserId ?? null,
            createdAt: new Date(),
          });
        },
      ),
    },
    reviewPermit: {
      count: jest.fn(async () => reviewPermits.length),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      users,
      locations,
      reviews,
      reports,
      moderationAuditLogs,
      reviewPermits,
    },
  };
};

describe('Moderation Integration', () => {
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

    stores.locations.push({
      id: 'location_1',
      publicId: 'moderation-place',
      name: 'Moderation Place',
      addressText: '1 Queue Street',
      status: LocationStatus.ACTIVE,
    });

    stores.reviews.push({
      id: 'review_1',
      locationId: 'location_1',
      userId: 'seed_user_1',
      rating: 4,
      comment:
        'This is a seeded review with enough detail to look realistic while testing moderation queues and report workflows.',
      status: ReviewStatus.VISIBLE,
      createdAt: new Date(),
    });

    stores.reviewPermits.push({ id: 'permit_1' }, { id: 'permit_2' });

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

  it('auto-hides review when report threshold is reached', async () => {
    for (let index = 1; index <= 3; index += 1) {
      const auth = await registerAndLoginUser(`review_reporter_${index}@test.com`);
      const response = await request(app.getHttpServer())
        .post('/api/reports')
        .set('Authorization', `Bearer ${auth.accessToken}`)
        .send({
          targetType: 'REVIEW',
          targetId: 'review_1',
          reason: 'This review appears misleading and does not reflect the actual customer experience.',
        });

      expect(response.status).toBe(201);
      if (index === 3) {
        expect(response.body.autoHidden).toBe(true);
        expect(response.body.reportCount).toBe(3);
      }
    }

    expect(stores.reviews[0]?.status).toBe(ReviewStatus.HIDDEN);
  });

  it('blocks duplicate reports for the same target by the same user', async () => {
    const auth = await registerAndLoginUser('duplicate_reporter@test.com');

    const first = await request(app.getHttpServer())
      .post('/api/reports')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        targetType: 'LOCATION',
        targetId: 'location_1',
        reason: 'Content appears inaccurate and should be reviewed by the moderation team quickly.',
      });

    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/api/reports')
      .set('Authorization', `Bearer ${auth.accessToken}`)
      .send({
        targetType: 'LOCATION',
        targetId: 'location_1',
        reason: 'Submitting a duplicate report should be rejected for this same target content.',
      });

    expect(second.status).toBe(409);
    expect(second.body.code).toBe('REPORT_ALREADY_SUBMITTED');
  });

  it('exposes moderation queue and admin overview metrics', async () => {
    const reporter1 = await registerAndLoginUser('queue_reporter_1@test.com');
    const reporter2 = await registerAndLoginUser('queue_reporter_2@test.com');
    const admin = await registerAndLoginUser('admin_queue@test.com', UserRole.ADMIN);

    await request(app.getHttpServer())
      .post('/api/reports')
      .set('Authorization', `Bearer ${reporter1.accessToken}`)
      .send({
        targetType: 'LOCATION',
        targetId: 'location_1',
        reason: 'Location details appear outdated and should be hidden until ownership updates them.',
      });

    await request(app.getHttpServer())
      .post('/api/reports')
      .set('Authorization', `Bearer ${reporter2.accessToken}`)
      .send({
        targetType: 'REVIEW',
        targetId: 'review_1',
        reason: 'Review includes potentially abusive language and likely violates quality guidelines.',
      });

    const queueResponse = await request(app.getHttpServer())
      .get('/api/admin/moderation/reports')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .query({ page: 1, pageSize: 10 });

    expect(queueResponse.status).toBe(200);
    expect(queueResponse.body.total).toBe(2);
    expect(queueResponse.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ targetType: 'LOCATION', targetId: 'location_1' }),
        expect.objectContaining({ targetType: 'REVIEW', targetId: 'review_1' }),
      ]),
    );

    const overviewResponse = await request(app.getHttpServer())
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${admin.accessToken}`);

    expect(overviewResponse.status).toBe(200);
    expect(overviewResponse.body.totalReportsLast7Days).toBe(2);
    expect(overviewResponse.body.hiddenReviewsCount).toBe(0);
    expect(overviewResponse.body.hiddenLocationsCount).toBe(0);
    expect(overviewResponse.body.verifySuccessCount).toBe(2);
    expect(overviewResponse.body.moderationQueueTargets).toBe(2);
  });

  it('lets admin hide/unhide/delete review and hide/unhide location', async () => {
    const admin = await registerAndLoginUser('admin_actions@test.com', UserRole.ADMIN);

    const hideReview = await request(app.getHttpServer())
      .post('/api/admin/moderation/reviews/review_1/hide')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Manual moderation hide.' });

    expect(hideReview.status).toBe(201);
    expect(stores.reviews[0]?.status).toBe(ReviewStatus.HIDDEN);

    const unhideReview = await request(app.getHttpServer())
      .post('/api/admin/moderation/reviews/review_1/unhide')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Manual moderation unhide.' });

    expect(unhideReview.status).toBe(201);
    expect(stores.reviews[0]?.status).toBe(ReviewStatus.VISIBLE);

    const hideLocation = await request(app.getHttpServer())
      .post('/api/admin/moderation/locations/location_1/hide')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Manual location hide.' });

    expect(hideLocation.status).toBe(201);
    expect(stores.locations[0]?.status).toBe(LocationStatus.HIDDEN);

    const unhideLocation = await request(app.getHttpServer())
      .post('/api/admin/moderation/locations/location_1/unhide')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Manual location unhide.' });

    expect(unhideLocation.status).toBe(201);
    expect(stores.locations[0]?.status).toBe(LocationStatus.ACTIVE);

    const deleteReview = await request(app.getHttpServer())
      .delete('/api/admin/moderation/reviews/review_1')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ reason: 'Manual review deletion.' });

    expect(deleteReview.status).toBe(200);
    expect(stores.reviews).toHaveLength(0);
    expect(stores.moderationAuditLogs.length).toBeGreaterThanOrEqual(5);
  });
});

