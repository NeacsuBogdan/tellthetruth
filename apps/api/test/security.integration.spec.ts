import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Response } from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpErrorFilter } from '../src/common/filters/http-error.filter';
import type { RequestWithId } from '../src/common/http/request-with-id';
import { JsonLoggerService } from '../src/common/logging/json-logger.service';

describe('Security Hardening Integration', () => {
  let app: INestApplication;

  beforeEach(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test?schema=public';
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_1234567890';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_1234567890';
    process.env.JWT_ACCESS_TTL = '15m';
    process.env.JWT_REFRESH_TTL = '7d';
    process.env.ENABLE_HELMET = 'true';
    process.env.ENABLE_CSP = 'true';
    process.env.ENABLE_SWAGGER = 'true';
    process.env.TRUST_PROXY = 'false';
    process.env.THROTTLE_TTL_MS = '60000';
    process.env.THROTTLE_LIMIT = '120';
    process.env.UPLOADS_CACHE_MAX_AGE_SECONDS = '86400';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    const logger = new JsonLoggerService();
    app.use((request: RequestWithId, response: Response, next: NextFunction) => {
      const requestId = randomUUID();
      request.requestId = requestId;
      response.setHeader('x-request-id', requestId);
      next();
    });
    app.useGlobalFilters(new HttpErrorFilter(logger));
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('adds request id header for successful responses', async () => {
    const response = await request(app.getHttpServer()).get('/api/health');
    expect(response.status).toBe(200);
    expect(typeof response.headers['x-request-id']).toBe('string');
    expect((response.headers['x-request-id'] as string).length).toBeGreaterThan(0);
  });

  it('returns consistent error payload with request id', async () => {
    const response = await request(app.getHttpServer()).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
    expect(typeof response.body.message).toBe('string');
    expect(typeof response.body.requestId).toBe('string');
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
  });
});
