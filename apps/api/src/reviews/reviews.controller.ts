import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  createReviewSchema,
  listLocationReviewsQuerySchema,
  type CreateReviewInput,
  type ListLocationReviewsQuery,
} from './reviews.schemas';
import { ReviewsService } from './reviews.service';

class CreateReviewBodyDto {
  permitId!: string;
  rating!: number;
  tags?: string[];
  comment!: string;
}

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('locations/:publicId/reviews')
  @ApiOkResponse({
    description: 'List verified reviews for one active location with pagination.',
  })
  listByLocation(
    @Param('publicId') publicId: string,
    @Query(new ZodValidationPipe(listLocationReviewsQuerySchema)) query: ListLocationReviewsQuery,
  ) {
    return this.reviewsService.listLocationReviews(publicId, query);
  }

  @Post('reviews')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  @ApiBody({ type: CreateReviewBodyDto })
  @ApiCreatedResponse({ description: 'Verified review created from one-time permit.' })
  @ApiTooManyRequestsResponse({
    description: 'Too many review submissions. Please try again later.',
  })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(createReviewSchema)) body: CreateReviewInput,
  ) {
    return this.reviewsService.createReview(user, body);
  }
}
