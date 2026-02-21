import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LocationStatus, MediaKind, UserRole, type User } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { STORAGE_PROVIDER, type StorageProvider } from '../src/storage/storage-provider';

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

interface MockLocationMedia {
  id: string;
  locationId: string;
  url: string;
  kind: MediaKind;
  createdAt: Date;
}

const createPrismaMock = () => {
  const users: User[] = [];
  const refreshTokens: MockRefreshToken[] = [];
  const locations: MockLocation[] = [];
  const locationMedia: MockLocationMedia[] = [];

  const withMedia = (location: MockLocation) => ({
    ...location,
    media: locationMedia
      .filter((item) => item.locationId === location.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  });

  const locationMatchesWhere = (location: MockLocation, where?: Record<string, unknown>): boolean => {
    if (!where) {
      return true;
    }

    if (typeof where.id === 'string' && location.id !== where.id) {
      return false;
    }

    if (typeof where.publicId === 'string' && location.publicId !== where.publicId) {
      return false;
    }

    if (typeof where.ownerUserId === 'string' && location.ownerUserId !== where.ownerUserId) {
      return false;
    }

    if (typeof where.status === 'string' && location.status !== where.status) {
      return false;
    }

    if (Array.isArray(where.OR) && where.OR.length > 0) {
      const hasMatch = where.OR.some((entry) => {
        const item = entry as Record<string, unknown>;
        const nameContains = (item.name as { contains?: string } | undefined)?.contains;
        const publicIdContains = (item.publicId as { contains?: string } | undefined)?.contains;
        const addressContains = (item.addressText as { contains?: string } | undefined)?.contains;

        return (
          (typeof nameContains === 'string' &&
            location.name.toLowerCase().includes(nameContains.toLowerCase())) ||
          (typeof publicIdContains === 'string' &&
            location.publicId.toLowerCase().includes(publicIdContains.toLowerCase())) ||
          (typeof addressContains === 'string' &&
            location.addressText.toLowerCase().includes(addressContains.toLowerCase()))
        );
      });

      if (!hasMatch) {
        return false;
      }
    }

    return true;
  };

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
      findMany: jest.fn(async ({ where, skip = 0, take = 25 }: Record<string, unknown>) => {
        return locations
          .filter((item) => locationMatchesWhere(item, where as Record<string, unknown> | undefined))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(skip as number, (skip as number) + (take as number))
          .map(withMedia);
      }),
      count: jest.fn(async ({ where }: { where?: Record<string, unknown> }) => {
        return locations.filter((item) => locationMatchesWhere(item, where)).length;
      }),
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string; publicId?: string }; include?: unknown }) => {
          if (where.id) {
            const location = locations.find((item) => item.id === where.id);
            return location ? withMedia(location) : null;
          }
          if (where.publicId) {
            const location = locations.find((item) => item.publicId === where.publicId);
            return location ? withMedia(location) : null;
          }
          return null;
        },
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { publicId?: string; status?: LocationStatus } }) => {
          const location = locations.find(
            (item) =>
              (where.publicId ? item.publicId === where.publicId : true) &&
              (where.status ? item.status === where.status : true),
          );
          return location ? withMedia(location) : null;
        },
      ),
      create: jest.fn(async ({ data }: { data: Omit<MockLocation, 'id' | 'createdAt'> }) => {
        const location: MockLocation = {
          id: `location_${locations.length + 1}`,
          createdAt: new Date(),
          ...data,
        };
        locations.push(location);
        return withMedia(location);
      }),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<Omit<MockLocation, 'id' | 'createdAt'>>;
        }) => {
          const location = locations.find((item) => item.id === where.id);
          if (!location) {
            throw new Error('Location not found');
          }
          Object.assign(location, data);
          return withMedia(location);
        },
      ),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const index = locations.findIndex((item) => item.id === where.id);
        if (index < 0) {
          throw new Error('Location not found');
        }
        const removed = locations.splice(index, 1)[0];
        if (!removed) {
          throw new Error('Location not found');
        }
        for (let i = locationMedia.length - 1; i >= 0; i -= 1) {
          const mediaItem = locationMedia[i];
          if (mediaItem && mediaItem.locationId === removed.id) {
            locationMedia.splice(i, 1);
          }
        }
        return removed;
      }),
    },
    locationMedia: {
      create: jest.fn(async ({ data }: { data: Omit<MockLocationMedia, 'id' | 'createdAt'> }) => {
        const media: MockLocationMedia = {
          id: `media_${locationMedia.length + 1}`,
          createdAt: new Date(),
          ...data,
        };
        locationMedia.push(media);
        return media;
      }),
      findFirst: jest.fn(
        async ({ where }: { where: { id?: string; locationId?: string; kind?: MediaKind } }) => {
          return (
            locationMedia.find(
              (item) =>
                (where.id ? item.id === where.id : true) &&
                (where.locationId ? item.locationId === where.locationId : true) &&
                (where.kind ? item.kind === where.kind : true),
            ) ?? null
          );
        },
      ),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const index = locationMedia.findIndex((item) => item.id === where.id);
        if (index < 0) {
          throw new Error('Media not found');
        }
        const [removed] = locationMedia.splice(index, 1);
        return removed;
      }),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      users,
      locations,
      locationMedia,
    },
  };
};

const createStorageMock = () => {
  const saveImage = jest.fn(async () => `/uploads/${Date.now()}-test.png`);
  const deleteByUrl = jest.fn(async () => undefined);

  return {
    storageMock: {
      saveImage,
      deleteByUrl,
    } satisfies StorageProvider,
    spies: {
      saveImage,
      deleteByUrl,
    },
  };
};

const createPngBuffer = () =>
  Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
    0x52,
  ]);

describe('Locations + Media Integration', () => {
  let app: INestApplication;
  let stores: ReturnType<typeof createPrismaMock>['stores'];
  let storageSpies: ReturnType<typeof createStorageMock>['spies'];

  const registerAndLoginOwner = async (email: string) => {
    const password = 'StrongPass1234';

    await request(app.getHttpServer()).post('/api/auth/register').send({
      email,
      password,
    });

    const user = stores.users.find((item) => item.email === email);
    if (!user) {
      throw new Error('User registration failed');
    }
    user.role = UserRole.OWNER;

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
    process.env.UPLOADS_DIR = 'apps/api/uploads';

    const { prismaMock, stores: dataStores } = createPrismaMock();
    stores = dataStores;

    const { storageMock, spies } = createStorageMock();
    storageSpies = spies;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(STORAGE_PROVIDER)
      .useValue(storageMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates and updates owner location with pin coordinates', async () => {
    const accessToken = await registerAndLoginOwner('owner1@test.com');

    const createResponse = await request(app.getHttpServer())
      .post('/api/owner/locations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Stage Four Place',
        description: 'A location created in integration test.',
        addressText: '22 Test Street',
        lat: 44.4359,
        lng: 26.1022,
        category: 'Cafe',
        tags: ['coffee', 'wifi'],
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.name).toBe('Stage Four Place');
    expect(createResponse.body.ownerUserId).toBe(stores.users[0]?.id);
    expect(createResponse.body.lat).toBe(44.4359);
    expect(createResponse.body.lng).toBe(26.1022);

    const locationId = createResponse.body.id as string;
    const updateResponse = await request(app.getHttpServer())
      .patch(`/api/owner/locations/${locationId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Updated Stage Four Place',
        lat: 44.441,
        lng: 26.11,
      });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.name).toBe('Updated Stage Four Place');
    expect(updateResponse.body.lat).toBe(44.441);
    expect(updateResponse.body.lng).toBe(26.11);
  });

  it('supports minimal claim flow and blocks conflicting claims', async () => {
    const ownerToken = await registerAndLoginOwner('owner2@test.com');
    const secondOwnerToken = await registerAndLoginOwner('owner3@test.com');

    stores.locations.push({
      id: 'location_claim_1',
      publicId: 'claimable-place-123',
      name: 'Claimable place',
      description: null,
      addressText: '10 Claim Street',
      lat: 44.43,
      lng: 26.1,
      category: 'Restaurant',
      tags: ['test'],
      status: LocationStatus.ACTIVE,
      createdAt: new Date(),
      ownerUserId: null,
    });

    const claimResponse = await request(app.getHttpServer())
      .post('/api/owner/locations/claim')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        locationPublicId: 'claimable-place-123',
      });

    expect(claimResponse.status).toBe(201);
    expect(claimResponse.body.ownerUserId).toBe(stores.users[0]?.id);

    const conflictResponse = await request(app.getHttpServer())
      .post('/api/owner/locations/claim')
      .set('Authorization', `Bearer ${secondOwnerToken}`)
      .send({
        locationPublicId: 'claimable-place-123',
      });

    expect(conflictResponse.status).toBe(409);
    expect(conflictResponse.body.code).toBe('LOCATION_ALREADY_CLAIMED');
  });

  it('uploads and deletes media, then cleans up on location delete', async () => {
    const accessToken = await registerAndLoginOwner('owner4@test.com');

    const createResponse = await request(app.getHttpServer())
      .post('/api/owner/locations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Media Test Place',
        description: 'Media test',
        addressText: '12 Media Street',
        lat: 44.4,
        lng: 26.2,
        category: 'Bar',
        tags: ['media'],
      });

    const locationId = createResponse.body.id as string;
    const uploadResponse = await request(app.getHttpServer())
      .post(`/api/owner/locations/${locationId}/media`)
      .set('Authorization', `Bearer ${accessToken}`)
      .field('kind', 'COVER')
      .attach('file', createPngBuffer(), {
        filename: 'cover.png',
        contentType: 'image/png',
      });

    expect(uploadResponse.status).toBe(201);
    expect(uploadResponse.body.coverUrl).toContain('/uploads/');
    expect(storageSpies.saveImage).toHaveBeenCalledTimes(1);

    const mediaId = uploadResponse.body.media[0]?.id as string;
    const deleteMediaResponse = await request(app.getHttpServer())
      .delete(`/api/owner/locations/${locationId}/media/${mediaId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(deleteMediaResponse.status).toBe(200);
    expect(deleteMediaResponse.body).toEqual({ success: true });
    expect(storageSpies.deleteByUrl).toHaveBeenCalledTimes(1);

    const secondUpload = await request(app.getHttpServer())
      .post(`/api/owner/locations/${locationId}/media`)
      .set('Authorization', `Bearer ${accessToken}`)
      .field('kind', 'GALLERY')
      .attach('file', createPngBuffer(), {
        filename: 'gallery.png',
        contentType: 'image/png',
      });

    expect(secondUpload.status).toBe(201);

    const deleteLocationResponse = await request(app.getHttpServer())
      .delete(`/api/owner/locations/${locationId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(deleteLocationResponse.status).toBe(200);
    expect(deleteLocationResponse.body).toEqual({ success: true });
    expect(storageSpies.deleteByUrl).toHaveBeenCalledTimes(2);
  });
});
