import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import express, { type NextFunction, type Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpErrorFilter } from './common/filters/http-error.filter';
import type { RequestWithId } from './common/http/request-with-id';
import { JsonLoggerService } from './common/logging/json-logger.service';
import { parseEnvironment } from './config/env.schema';
import { resolveUploadsDirectory } from './storage/uploads-path';

async function bootstrap(): Promise<void> {
  const env = parseEnvironment(process.env);
  const logger = new JsonLoggerService();
  const app = await NestFactory.create(AppModule, {
    logger,
  });
  app.useLogger(logger);

  const corsOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (env.TRUST_PROXY === 'true') {
    (app.getHttpAdapter().getInstance() as express.Application).set('trust proxy', 1);
  }

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 86_400,
  });

  app.use((request: RequestWithId, response: Response, next: NextFunction) => {
    const incomingRequestId = request.headers['x-request-id'];
    const requestId =
      typeof incomingRequestId === 'string' && incomingRequestId.trim().length > 0
        ? incomingRequestId.trim().slice(0, 128)
        : randomUUID();

    request.requestId = requestId;
    response.setHeader('x-request-id', requestId);

    const start = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      logger.log(
        {
          requestId,
          method: request.method,
          path: request.originalUrl ?? request.url,
          statusCode: response.statusCode,
          durationMs: Number(durationMs.toFixed(2)),
        },
        'HTTP',
      );
    });

    next();
  });

  if (env.ENABLE_HELMET === 'true') {
    app.use(
      helmet({
        crossOriginResourcePolicy: {
          policy: 'cross-origin',
        },
        contentSecurityPolicy:
          env.ENABLE_CSP === 'true'
            ? {
                directives: {
                  defaultSrc: ["'self'"],
                  baseUri: ["'self'"],
                  frameAncestors: ["'none'"],
                  objectSrc: ["'none'"],
                  scriptSrc: ["'self'", "'unsafe-inline'"],
                  styleSrc: ["'self'", "'unsafe-inline'"],
                  imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
                  fontSrc: ["'self'", 'data:', 'https:'],
                  connectSrc: ["'self'", ...corsOrigins],
                },
              }
            : false,
        hsts: env.NODE_ENV === 'production',
        referrerPolicy: {
          policy: 'no-referrer',
        },
      }),
    );
  }

  app.use(compression({ threshold: 1024 }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new HttpErrorFilter(logger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use(
    '/uploads',
    express.static(resolveUploadsDirectory(), {
      etag: true,
      maxAge: env.UPLOADS_CACHE_MAX_AGE_SECONDS * 1000,
      setHeaders: (response) => {
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader(
          'Cache-Control',
          `public, max-age=${env.UPLOADS_CACHE_MAX_AGE_SECONDS}, must-revalidate`,
        );
      },
    }),
  );

  if (env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('TellTheTruth API')
      .setDescription('TellTheTruth V2 backend API')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(env.API_PORT);
}

void bootstrap();
