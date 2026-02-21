import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

interface MockUser {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

interface MockRefreshToken {
  tokenHash: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

type UserFindUniqueArgs = {
  where: {
    id?: string;
    email?: string;
  };
};

type UserCreateArgs = {
  data: {
    email: string;
    passwordHash: string;
    role: UserRole;
  };
};

type RefreshTokenCreateArgs = {
  data: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
  };
};

type RefreshTokenFindUniqueArgs = {
  where: {
    tokenHash: string;
  };
};

type RefreshTokenUpdateManyArgs = {
  where: {
    tokenHash: string;
    revokedAt: null;
  };
  data: {
    revokedAt: Date;
  };
};

const makeTokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');

const createPrismaMock = () => {
  const users: MockUser[] = [];
  const refreshTokens: MockRefreshToken[] = [];

  const prismaMock = {
    user: {
      findUnique: jest.fn(async ({ where }: UserFindUniqueArgs) => {
        if (where.email) {
          return users.find((user) => user.email === where.email) ?? null;
        }
        if (where.id) {
          return users.find((user) => user.id === where.id) ?? null;
        }
        return null;
      }),
      create: jest.fn(async ({ data }: UserCreateArgs) => {
        const newUser: MockUser = {
          id: `user_${users.length + 1}`,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
          createdAt: new Date(),
        };
        users.push(newUser);
        return newUser;
      }),
    },
    refreshToken: {
      create: jest.fn(async ({ data }: RefreshTokenCreateArgs) => {
        const token: MockRefreshToken = {
          tokenHash: data.tokenHash,
          userId: data.userId,
          expiresAt: data.expiresAt,
          revokedAt: null,
          createdAt: new Date(),
        };
        refreshTokens.push(token);
        return token;
      }),
      findUnique: jest.fn(async ({ where }: RefreshTokenFindUniqueArgs) => {
        return refreshTokens.find((token) => token.tokenHash === where.tokenHash) ?? null;
      }),
      updateMany: jest.fn(async ({ where, data }: RefreshTokenUpdateManyArgs) => {
        let count = 0;
        refreshTokens.forEach((token) => {
          if (token.tokenHash === where.tokenHash && token.revokedAt === where.revokedAt) {
            token.revokedAt = data.revokedAt;
            count += 1;
          }
        });
        return { count };
      }),
    },
  };

  return {
    prismaMock: prismaMock as unknown as PrismaService,
    stores: {
      users,
      refreshTokens,
    },
  };
};

describe('Auth Integration', () => {
  let app: INestApplication;
  let stores: ReturnType<typeof createPrismaMock>['stores'];

  beforeEach(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_1234567890';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_1234567890';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL = '7d';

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

  it('registers a user and issues session tokens', async () => {
    const response = await request(app.getHttpServer()).post('/api/auth/register').send({
      email: 'User@Example.com',
      password: 'StrongPass1234',
    });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('user@example.com');
    expect(response.body.user.role).toBe('USER');
    expect(typeof response.body.accessToken).toBe('string');
    expect(typeof response.body.refreshToken).toBe('string');
    expect(stores.users).toHaveLength(1);
    expect(stores.refreshTokens).toHaveLength(1);
    const firstRefreshToken = stores.refreshTokens[0];
    if (!firstRefreshToken) {
      throw new Error('Expected refresh token to be persisted');
    }
    expect(firstRefreshToken.tokenHash).toHaveLength(64);
  });

  it('rejects login with invalid credentials', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({
      email: 'auth@test.com',
      password: 'StrongPass1234',
    });

    const response = await request(app.getHttpServer()).post('/api/auth/login').send({
      email: 'auth@test.com',
      password: 'WrongPass9999',
    });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rotates refresh token and blocks reuse of old token', async () => {
    const registerResponse = await request(app.getHttpServer()).post('/api/auth/register').send({
      email: 'rotate@test.com',
      password: 'StrongPass1234',
    });

    const oldRefreshToken = registerResponse.body.refreshToken as string;

    const refreshResponse = await request(app.getHttpServer()).post('/api/auth/refresh').send({
      refreshToken: oldRefreshToken,
    });

    expect(refreshResponse.status).toBe(200);
    expect(typeof refreshResponse.body.refreshToken).toBe('string');
    expect(refreshResponse.body.refreshToken).not.toBe(oldRefreshToken);

    const oldRefreshHash = makeTokenHash(oldRefreshToken);
    const oldTokenRecord = stores.refreshTokens.find((token) => token.tokenHash === oldRefreshHash);
    expect(oldTokenRecord?.revokedAt).toBeInstanceOf(Date);

    const reuseResponse = await request(app.getHttpServer()).post('/api/auth/refresh').send({
      refreshToken: oldRefreshToken,
    });

    expect(reuseResponse.status).toBe(401);
    expect(reuseResponse.body.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('revokes refresh token on logout', async () => {
    const registerResponse = await request(app.getHttpServer()).post('/api/auth/register').send({
      email: 'logout@test.com',
      password: 'StrongPass1234',
    });

    const refreshToken = registerResponse.body.refreshToken as string;

    const logoutResponse = await request(app.getHttpServer()).post('/api/auth/logout').send({
      refreshToken,
    });

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body).toEqual({ success: true });

    const refreshResponse = await request(app.getHttpServer()).post('/api/auth/refresh').send({
      refreshToken,
    });

    expect(refreshResponse.status).toBe(401);
    expect(refreshResponse.body.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('rate limits repeated auth attempts', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(app.getHttpServer()).post('/api/auth/login').send({
        email: 'nobody@test.com',
        password: 'StrongPass1234',
      });
      expect(response.status).toBe(401);
    }

    const limitedResponse = await request(app.getHttpServer()).post('/api/auth/login').send({
      email: 'nobody@test.com',
      password: 'StrongPass1234',
    });

    expect(limitedResponse.status).toBe(429);
  });
});
