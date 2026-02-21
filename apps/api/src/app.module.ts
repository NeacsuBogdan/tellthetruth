import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { parseEnvironment } from './config/env.schema';
import { EventsModule } from './events/events.module';
import { HealthModule } from './health/health.module';
import { LocationsModule } from './locations/locations.module';
import { ModerationModule } from './moderation/moderation.module';
import { PrismaModule } from './prisma/prisma.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { ReviewsModule } from './reviews/reviews.module';
import { UsersModule } from './users/users.module';
import { VerificationModule } from './verification/verification.module';

@Module({
  imports: [
    PrismaModule,
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const env = parseEnvironment(process.env);

        return [
          {
            name: 'default',
            ttl: env.THROTTLE_TTL_MS,
            limit: env.THROTTLE_LIMIT,
          },
        ];
      },
    }),
    HealthModule,
    AuthModule,
    EventsModule,
    AnalyticsModule,
    UsersModule,
    LocationsModule,
    ModerationModule,
    RecommendationsModule,
    VerificationModule,
    ReviewsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
