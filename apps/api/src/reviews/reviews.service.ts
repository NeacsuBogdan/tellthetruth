import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LocationStatus, ReviewStatus, type Review, type User } from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateReviewInput, ListLocationReviewsQuery } from './reviews.schemas';

interface ReviewWithAuthor extends Review {
  user: Pick<User, 'id'>;
}

interface ReviewSummaryView {
  averageRating: number;
  reviewCount: number;
}

export interface ReviewView {
  id: string;
  locationId: string;
  userId: string;
  authorLabel: string;
  rating: number;
  tags: string[];
  comment: string;
  verifiedAt: string;
  createdAt: string;
}

export interface CreateReviewResponse {
  review: ReviewView;
  locationId: string;
  locationPublicId: string;
}

export interface PaginatedReviewsResponse {
  items: ReviewView[];
  page: number;
  pageSize: number;
  total: number;
  summary: ReviewSummaryView;
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsService: EventsService,
  ) {}

  async createReview(user: JwtAccessPayload, input: CreateReviewInput): Promise<CreateReviewResponse> {
    const permit = await this.prisma.reviewPermit.findUnique({
      where: {
        id: input.permitId,
      },
      include: {
        location: {
          select: {
            id: true,
            publicId: true,
            status: true,
          },
        },
      },
    });

    if (!permit || !permit.location) {
      throw new NotFoundException({
        code: 'REVIEW_PERMIT_NOT_FOUND',
        message: 'Review permit not found.',
      });
    }

    if (permit.userId !== user.sub) {
      throw new ForbiddenException({
        code: 'REVIEW_PERMIT_FORBIDDEN',
        message: 'This review permit does not belong to your account.',
      });
    }

    if (permit.location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'LOCATION_NOT_ACTIVE',
        message: 'Location is not active for reviews.',
      });
    }

    const now = new Date();
    if (permit.usedAt || permit.expiresAt <= now) {
      throw new ConflictException({
        code: 'REVIEW_PERMIT_INVALID',
        message: 'Review permit is already used or expired.',
      });
    }

    const claimResult = await this.prisma.reviewPermit.updateMany({
      where: {
        id: permit.id,
        userId: user.sub,
        usedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      data: {
        usedAt: now,
      },
    });

    if (claimResult.count !== 1) {
      throw new ConflictException({
        code: 'REVIEW_PERMIT_INVALID',
        message: 'Review permit is already used or expired.',
      });
    }

    const created = await this.prisma.review.create({
      data: {
        userId: user.sub,
        locationId: permit.locationId,
        rating: input.rating,
        tags: input.tags,
        comment: input.comment.replace(/\s+/g, ' ').trim(),
        verifiedAt: now,
        status: ReviewStatus.VISIBLE,
      },
      include: {
        user: {
          select: {
            id: true,
          },
        },
      },
    });

    await this.eventsService.recordSystemEvent({
      eventType: 'REVIEW_SUBMIT',
      userId: user.sub,
      locationId: permit.locationId,
      dedupeKey: `review:${created.id}`,
      metadata: {
        rating: created.rating,
        source: 'server',
      },
    });

    return {
      review: this.toReviewView(created),
      locationId: permit.location.id,
      locationPublicId: permit.location.publicId,
    };
  }

  async listLocationReviews(
    publicId: string,
    query: ListLocationReviewsQuery,
  ): Promise<PaginatedReviewsResponse> {
    const location = await this.prisma.location.findFirst({
      where: {
        publicId,
        status: LocationStatus.ACTIVE,
      },
      select: {
        id: true,
      },
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    const skip = (query.page - 1) * query.pageSize;
    const where = {
      locationId: location.id,
      status: ReviewStatus.VISIBLE,
    };

    const [items, total, aggregate] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        orderBy: [
          {
            createdAt: 'desc',
          },
          {
            id: 'desc',
          },
        ],
        skip,
        take: query.pageSize,
        include: {
          user: {
            select: {
              id: true,
            },
          },
        },
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.aggregate({
        where,
        _avg: {
          rating: true,
        },
        _count: {
          _all: true,
        },
      }),
    ]);

    return {
      items: items.map((item) => this.toReviewView(item)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      summary: {
        averageRating: Number(aggregate._avg.rating ?? 0),
        reviewCount: aggregate._count._all,
      },
    };
  }

  private toReviewView(review: ReviewWithAuthor): ReviewView {
    return {
      id: review.id,
      locationId: review.locationId,
      userId: review.userId,
      authorLabel: `Verified user ${review.user.id.slice(-4)}`,
      rating: review.rating,
      tags: review.tags,
      comment: review.comment,
      verifiedAt: review.verifiedAt.toISOString(),
      createdAt: review.createdAt.toISOString(),
    };
  }
}
