import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventType } from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

const TRACKED_EVENT_TYPES = [
  EventType.VIEW_LOCATION,
  EventType.FAVORITE_ADD,
  EventType.VERIFY_SUCCESS,
  EventType.REVIEW_SUBMIT,
] as const;

interface TrendPoint {
  date: string;
  views: number;
  favoritesAdds: number;
  verifySuccess: number;
  reviewSubmit: number;
}

interface LocationSummary {
  id: string;
  publicId: string;
  name: string;
}

export interface OwnerAnalyticsResponse {
  totals: {
    views: number;
    favoritesAdds: number;
    verifiedReviews: number;
  };
  funnel: {
    verifySuccess: number;
    reviewSubmit: number;
    conversionRate: number;
  };
  trends: {
    last7Days: TrendPoint[];
    last30Days: TrendPoint[];
  };
  topLocations: Array<{
    locationId: string;
    publicId: string;
    name: string;
    views: number;
    verifiedReviews: number;
  }>;
}

export interface OwnerLocationAnalyticsResponse {
  location: {
    id: string;
    publicId: string;
    name: string;
  };
  totals: {
    views: number;
    favoritesAdds: number;
    verifiedReviews: number;
  };
  funnel: {
    verifySuccess: number;
    reviewSubmit: number;
    conversionRate: number;
  };
  trends: {
    last7Days: TrendPoint[];
    last30Days: TrendPoint[];
  };
}

@Injectable()
export class OwnerAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnerAnalytics(user: JwtAccessPayload): Promise<OwnerAnalyticsResponse> {
    const managedLocations = await this.getManagedLocations(user);

    if (managedLocations.length === 0) {
      return {
        totals: {
          views: 0,
          favoritesAdds: 0,
          verifiedReviews: 0,
        },
        funnel: {
          verifySuccess: 0,
          reviewSubmit: 0,
          conversionRate: 0,
        },
        trends: {
          last7Days: this.createTrendWindow(7),
          last30Days: this.createTrendWindow(30),
        },
        topLocations: [],
      };
    }

    const locationMap = new Map(managedLocations.map((item) => [item.id, item]));
    const locationIds = managedLocations.map((item) => item.id);

    const events = await this.prisma.event.findMany({
      where: {
        locationId: {
          in: locationIds,
        },
        eventType: {
          in: [...TRACKED_EVENT_TYPES],
        },
      },
      select: {
        locationId: true,
        eventType: true,
        createdAt: true,
      },
    });

    const totals = this.computeTotals(events);
    const trends = this.computeTrends(events);

    const viewCountsByLocation = new Map<string, number>();
    const reviewCountsByLocation = new Map<string, number>();

    for (const event of events) {
      if (event.eventType === EventType.VIEW_LOCATION) {
        viewCountsByLocation.set(event.locationId, (viewCountsByLocation.get(event.locationId) ?? 0) + 1);
      }
      if (event.eventType === EventType.REVIEW_SUBMIT) {
        reviewCountsByLocation.set(event.locationId, (reviewCountsByLocation.get(event.locationId) ?? 0) + 1);
      }
    }

    const topLocations = managedLocations
      .map((location) => ({
        locationId: location.id,
        publicId: location.publicId,
        name: location.name,
        views: viewCountsByLocation.get(location.id) ?? 0,
        verifiedReviews: reviewCountsByLocation.get(location.id) ?? 0,
      }))
      .filter((item) => item.views > 0 || item.verifiedReviews > 0)
      .sort((a, b) => {
        if (b.views !== a.views) {
          return b.views - a.views;
        }
        return b.verifiedReviews - a.verifiedReviews;
      })
      .slice(0, 5);

    return {
      totals: {
        views: totals.views,
        favoritesAdds: totals.favoritesAdds,
        verifiedReviews: totals.reviewSubmit,
      },
      funnel: {
        verifySuccess: totals.verifySuccess,
        reviewSubmit: totals.reviewSubmit,
        conversionRate: this.computeConversionRate(totals.verifySuccess, totals.reviewSubmit),
      },
      trends,
      topLocations: topLocations.map((item) => ({
        ...item,
        name: locationMap.get(item.locationId)?.name ?? item.name,
      })),
    };
  }

  async getOwnerLocationAnalytics(
    user: JwtAccessPayload,
    locationId: string,
  ): Promise<OwnerLocationAnalyticsResponse> {
    const location = await this.prisma.location.findUnique({
      where: {
        id: locationId,
      },
      select: {
        id: true,
        publicId: true,
        name: true,
        ownerUserId: true,
      },
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    if (user.role !== 'ADMIN' && location.ownerUserId !== user.sub) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not own this location.',
      });
    }

    const events = await this.prisma.event.findMany({
      where: {
        locationId,
        eventType: {
          in: [...TRACKED_EVENT_TYPES],
        },
      },
      select: {
        eventType: true,
        createdAt: true,
      },
    });

    const totals = this.computeTotals(
      events.map((event) => ({
        ...event,
        locationId,
      })),
    );

    const trends = this.computeTrends(
      events.map((event) => ({
        ...event,
        locationId,
      })),
    );

    return {
      location: {
        id: location.id,
        publicId: location.publicId,
        name: location.name,
      },
      totals: {
        views: totals.views,
        favoritesAdds: totals.favoritesAdds,
        verifiedReviews: totals.reviewSubmit,
      },
      funnel: {
        verifySuccess: totals.verifySuccess,
        reviewSubmit: totals.reviewSubmit,
        conversionRate: this.computeConversionRate(totals.verifySuccess, totals.reviewSubmit),
      },
      trends,
    };
  }

  private async getManagedLocations(user: JwtAccessPayload): Promise<LocationSummary[]> {
    const where = user.role === 'ADMIN' ? {} : { ownerUserId: user.sub };

    const locations = await this.prisma.location.findMany({
      where,
      select: {
        id: true,
        publicId: true,
        name: true,
      },
    });

    return locations;
  }

  private computeTotals(
    events: Array<{
      locationId: string;
      eventType: EventType;
      createdAt: Date;
    }>,
  ) {
    const totals = {
      views: 0,
      favoritesAdds: 0,
      verifySuccess: 0,
      reviewSubmit: 0,
    };

    for (const event of events) {
      switch (event.eventType) {
        case EventType.VIEW_LOCATION:
          totals.views += 1;
          break;
        case EventType.FAVORITE_ADD:
          totals.favoritesAdds += 1;
          break;
        case EventType.VERIFY_SUCCESS:
          totals.verifySuccess += 1;
          break;
        case EventType.REVIEW_SUBMIT:
          totals.reviewSubmit += 1;
          break;
        default:
          break;
      }
    }

    return totals;
  }

  private computeTrends(
    events: Array<{
      locationId: string;
      eventType: EventType;
      createdAt: Date;
    }>,
  ) {
    const today = this.startOfDay(new Date());
    const start30 = this.shiftDays(today, -29);
    const last30Days = this.createTrendWindow(30);
    const trendByDate = new Map(last30Days.map((point) => [point.date, point]));

    for (const event of events) {
      if (event.createdAt < start30) {
        continue;
      }

      const dateKey = this.toDateKey(event.createdAt);
      const trendPoint = trendByDate.get(dateKey);
      if (!trendPoint) {
        continue;
      }

      switch (event.eventType) {
        case EventType.VIEW_LOCATION:
          trendPoint.views += 1;
          break;
        case EventType.FAVORITE_ADD:
          trendPoint.favoritesAdds += 1;
          break;
        case EventType.VERIFY_SUCCESS:
          trendPoint.verifySuccess += 1;
          break;
        case EventType.REVIEW_SUBMIT:
          trendPoint.reviewSubmit += 1;
          break;
        default:
          break;
      }
    }

    const last7Days = last30Days.slice(-7);

    return {
      last7Days,
      last30Days,
    };
  }

  private createTrendWindow(days: number): TrendPoint[] {
    const today = this.startOfDay(new Date());

    return Array.from({ length: days }, (_, index) => {
      const date = this.shiftDays(today, index - (days - 1));
      return {
        date: this.toDateKey(date),
        views: 0,
        favoritesAdds: 0,
        verifySuccess: 0,
        reviewSubmit: 0,
      };
    });
  }

  private computeConversionRate(verifySuccess: number, reviewSubmit: number): number {
    if (verifySuccess === 0) {
      return 0;
    }

    return Number(((reviewSubmit / verifySuccess) * 100).toFixed(2));
  }

  private startOfDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }

  private shiftDays(date: Date, offset: number): Date {
    const shifted = new Date(date);
    shifted.setUTCDate(shifted.getUTCDate() + offset);
    return shifted;
  }

  private toDateKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}


