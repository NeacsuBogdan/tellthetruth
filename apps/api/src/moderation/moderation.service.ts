import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LocationStatus,
  ModerationActionType,
  ReportTargetType,
  ReviewStatus,
} from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { parseEnvironment } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateReportInput,
  ListModerationQueueQuery,
  ModerationActionBody,
} from './moderation.schemas';

interface ModerationQueueLocation {
  id: string;
  publicId: string;
  name: string;
  addressText: string;
  status: LocationStatus;
}

interface ModerationQueueReview {
  id: string;
  rating: number;
  status: ReviewStatus;
  commentSnippet: string;
  locationId: string;
  locationPublicId: string;
  locationName: string;
}

export interface ReportSubmissionResponse {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  autoHidden: boolean;
  createdAt: string;
}

export interface ModerationQueueItem {
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  lastReportedAt: string;
  status: string;
  location: ModerationQueueLocation | null;
  review: ModerationQueueReview | null;
}

export interface PaginatedModerationQueueResponse {
  items: ModerationQueueItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AdminOverviewResponse {
  totalReportsLast7Days: number;
  hiddenReviewsCount: number;
  hiddenLocationsCount: number;
  verifySuccessCount: number;
  moderationQueueTargets: number;
}

@Injectable()
export class ModerationService {
  private readonly env = parseEnvironment(process.env);

  constructor(private readonly prisma: PrismaService) {}

  async submitReport(user: JwtAccessPayload, input: CreateReportInput): Promise<ReportSubmissionResponse> {
    await this.ensureTargetExists(input.targetType, input.targetId);

    let report;
    try {
      report = await this.prisma.report.create({
        data: {
          reporterUserId: user.sub,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
        },
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException({
          code: 'REPORT_ALREADY_SUBMITTED',
          message: 'You already reported this content.',
        });
      }
      throw error;
    }

    const reportCount = await this.prisma.report.count({
      where: {
        targetType: input.targetType,
        targetId: input.targetId,
      },
    });

    const autoHidden =
      reportCount >= this.env.MODERATION_AUTO_HIDE_REPORTS_THRESHOLD
        ? await this.applyAutoHide(input.targetType, input.targetId, reportCount)
        : false;

    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reportCount,
      autoHidden,
      createdAt: report.createdAt.toISOString(),
    };
  }

  async listModerationQueue(query: ListModerationQueueQuery): Promise<PaginatedModerationQueueResponse> {
    const grouped = await this.prisma.report.groupBy({
      by: ['targetType', 'targetId'],
      where: query.targetType ? { targetType: query.targetType } : undefined,
      _count: {
        _all: true,
      },
      _max: {
        createdAt: true,
      },
      orderBy: {
        _max: {
          createdAt: 'desc',
        },
      },
    });

    const skip = (query.page - 1) * query.pageSize;
    const paged = grouped.slice(skip, skip + query.pageSize);

    const locationIds = paged
      .filter((item) => item.targetType === ReportTargetType.LOCATION)
      .map((item) => item.targetId);
    const reviewIds = paged
      .filter((item) => item.targetType === ReportTargetType.REVIEW)
      .map((item) => item.targetId);

    const locations =
      locationIds.length > 0
        ? await this.prisma.location.findMany({
            where: {
              id: {
                in: locationIds,
              },
            },
            select: {
              id: true,
              publicId: true,
              name: true,
              addressText: true,
              status: true,
            },
          })
        : [];

    const reviews =
      reviewIds.length > 0
        ? await this.prisma.review.findMany({
            where: {
              id: {
                in: reviewIds,
              },
            },
            select: {
              id: true,
              rating: true,
              status: true,
              comment: true,
              location: {
                select: {
                  id: true,
                  publicId: true,
                  name: true,
                },
              },
            },
          })
        : [];

    const locationMap = new Map(locations.map((location) => [location.id, location]));
    const reviewMap = new Map(reviews.map((review) => [review.id, review]));

    return {
      items: paged.map((group) => {
        const location = group.targetType === ReportTargetType.LOCATION ? locationMap.get(group.targetId) ?? null : null;
        const review = group.targetType === ReportTargetType.REVIEW ? reviewMap.get(group.targetId) ?? null : null;

        return {
          targetType: group.targetType,
          targetId: group.targetId,
          reportCount: group._count._all,
          lastReportedAt: (group._max.createdAt ?? new Date(0)).toISOString(),
          status:
            group.targetType === ReportTargetType.LOCATION
              ? location?.status ?? 'DELETED'
              : review?.status ?? 'DELETED',
          location: location
            ? {
                id: location.id,
                publicId: location.publicId,
                name: location.name,
                addressText: location.addressText,
                status: location.status,
              }
            : null,
          review: review
            ? {
                id: review.id,
                rating: review.rating,
                status: review.status,
                commentSnippet:
                  review.comment.length > 140 ? `${review.comment.slice(0, 140)}...` : review.comment,
                locationId: review.location.id,
                locationPublicId: review.location.publicId,
                locationName: review.location.name,
              }
            : null,
        };
      }),
      page: query.page,
      pageSize: query.pageSize,
      total: grouped.length,
    };
  }

  async getAdminOverview(): Promise<AdminOverviewResponse> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [totalReportsLast7Days, hiddenReviewsCount, hiddenLocationsCount, verifySuccessCount, queueGroups] =
      await Promise.all([
        this.prisma.report.count({
          where: {
            createdAt: {
              gte: sevenDaysAgo,
            },
          },
        }),
        this.prisma.review.count({
          where: {
            status: ReviewStatus.HIDDEN,
          },
        }),
        this.prisma.location.count({
          where: {
            status: LocationStatus.HIDDEN,
          },
        }),
        this.prisma.reviewPermit.count(),
        this.prisma.report.groupBy({
          by: ['targetType', 'targetId'],
        }),
      ]);

    return {
      totalReportsLast7Days,
      hiddenReviewsCount,
      hiddenLocationsCount,
      verifySuccessCount,
      moderationQueueTargets: queueGroups.length,
    };
  }

  async hideReview(actor: JwtAccessPayload, reviewId: string, body: ModerationActionBody): Promise<{ success: true }> {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) {
      throw new NotFoundException({
        code: 'REVIEW_NOT_FOUND',
        message: 'Review not found.',
      });
    }

    await this.prisma.review.update({
      where: { id: reviewId },
      data: {
        status: ReviewStatus.HIDDEN,
      },
    });

    await this.logModerationAction({
      targetType: ReportTargetType.REVIEW,
      targetId: reviewId,
      actorUserId: actor.sub,
      actionType: ModerationActionType.ADMIN_HIDE,
      reason: body.reason,
    });

    return { success: true };
  }

  async unhideReview(
    actor: JwtAccessPayload,
    reviewId: string,
    body: ModerationActionBody,
  ): Promise<{ success: true }> {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) {
      throw new NotFoundException({
        code: 'REVIEW_NOT_FOUND',
        message: 'Review not found.',
      });
    }

    await this.prisma.review.update({
      where: { id: reviewId },
      data: {
        status: ReviewStatus.VISIBLE,
      },
    });

    await this.logModerationAction({
      targetType: ReportTargetType.REVIEW,
      targetId: reviewId,
      actorUserId: actor.sub,
      actionType: ModerationActionType.ADMIN_UNHIDE,
      reason: body.reason,
    });

    return { success: true };
  }

  async deleteReview(
    actor: JwtAccessPayload,
    reviewId: string,
    body: ModerationActionBody,
  ): Promise<{ success: true }> {
    const deleted = await this.prisma.review.deleteMany({
      where: {
        id: reviewId,
      },
    });

    if (deleted.count !== 1) {
      throw new NotFoundException({
        code: 'REVIEW_NOT_FOUND',
        message: 'Review not found.',
      });
    }

    await this.logModerationAction({
      targetType: ReportTargetType.REVIEW,
      targetId: reviewId,
      actorUserId: actor.sub,
      actionType: ModerationActionType.ADMIN_DELETE,
      reason: body.reason,
    });

    return { success: true };
  }

  async hideLocation(
    actor: JwtAccessPayload,
    locationId: string,
    body: ModerationActionBody,
  ): Promise<{ success: true }> {
    const location = await this.prisma.location.findUnique({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    await this.prisma.location.update({
      where: { id: locationId },
      data: {
        status: LocationStatus.HIDDEN,
      },
    });

    await this.logModerationAction({
      targetType: ReportTargetType.LOCATION,
      targetId: locationId,
      actorUserId: actor.sub,
      actionType: ModerationActionType.ADMIN_HIDE,
      reason: body.reason,
    });

    return { success: true };
  }

  async unhideLocation(
    actor: JwtAccessPayload,
    locationId: string,
    body: ModerationActionBody,
  ): Promise<{ success: true }> {
    const location = await this.prisma.location.findUnique({ where: { id: locationId } });
    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    await this.prisma.location.update({
      where: { id: locationId },
      data: {
        status: LocationStatus.ACTIVE,
      },
    });

    await this.logModerationAction({
      targetType: ReportTargetType.LOCATION,
      targetId: locationId,
      actorUserId: actor.sub,
      actionType: ModerationActionType.ADMIN_UNHIDE,
      reason: body.reason,
    });

    return { success: true };
  }

  private async ensureTargetExists(targetType: ReportTargetType, targetId: string): Promise<void> {
    if (targetType === ReportTargetType.LOCATION) {
      const location = await this.prisma.location.findUnique({
        where: {
          id: targetId,
        },
      });

      if (!location) {
        throw new NotFoundException({
          code: 'REPORT_TARGET_NOT_FOUND',
          message: 'Location not found for reporting.',
        });
      }

      return;
    }

    const review = await this.prisma.review.findUnique({
      where: {
        id: targetId,
      },
    });

    if (!review) {
      throw new NotFoundException({
        code: 'REPORT_TARGET_NOT_FOUND',
        message: 'Review not found for reporting.',
      });
    }
  }

  private async applyAutoHide(
    targetType: ReportTargetType,
    targetId: string,
    reportCount: number,
  ): Promise<boolean> {
    if (targetType === ReportTargetType.LOCATION) {
      const hidden = await this.prisma.location.updateMany({
        where: {
          id: targetId,
          status: {
            not: LocationStatus.HIDDEN,
          },
        },
        data: {
          status: LocationStatus.HIDDEN,
        },
      });

      if (hidden.count > 0) {
        await this.logModerationAction({
          targetType,
          targetId,
          actionType: ModerationActionType.AUTO_HIDE,
          reason: `Auto-hidden after ${reportCount} reports.`,
        });
      }

      return hidden.count > 0;
    }

    const hidden = await this.prisma.review.updateMany({
      where: {
        id: targetId,
        status: {
          not: ReviewStatus.HIDDEN,
        },
      },
      data: {
        status: ReviewStatus.HIDDEN,
      },
    });

    if (hidden.count > 0) {
      await this.logModerationAction({
        targetType,
        targetId,
        actionType: ModerationActionType.AUTO_HIDE,
        reason: `Auto-hidden after ${reportCount} reports.`,
      });
    }

    return hidden.count > 0;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private async logModerationAction(input: {
    targetType: ReportTargetType;
    targetId: string;
    actionType: ModerationActionType;
    reason?: string;
    actorUserId?: string;
  }): Promise<void> {
    await this.prisma.moderationAuditLog.create({
      data: {
        targetType: input.targetType,
        targetId: input.targetId,
        actionType: input.actionType,
        reason: input.reason,
        actorUserId: input.actorUserId,
      },
    });
  }
}

