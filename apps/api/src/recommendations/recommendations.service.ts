import { Injectable } from '@nestjs/common';
import { EventType, LocationStatus, MediaKind, ReviewStatus, type Prisma } from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { parseEnvironment } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import type { RecommendationsRequestInput } from './recommendations.schemas';

export interface RecommendationLocationView {
  id: string;
  publicId: string;
  name: string;
  addressText: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
  status: LocationStatus;
  coverUrl: string | null;
  averageRating: number;
  reviewCount: number;
}

interface FallbackScoreEntry {
  locationId: string;
  score: number;
}

const POPULARITY_WEIGHTS: Record<EventType, number> = {
  VIEW_LOCATION: 1,
  CLICK_LOCATION: 0.6,
  FAVORITE_ADD: 2,
  FAVORITE_REMOVE: -1,
  REVIEW_SUBMIT: 3,
  VERIFY_SUCCESS: 1.5,
};

const PREFERENCE_WEIGHTS: Record<EventType, number> = {
  VIEW_LOCATION: 1,
  CLICK_LOCATION: 1.2,
  FAVORITE_ADD: 2,
  FAVORITE_REMOVE: -1,
  REVIEW_SUBMIT: 2.5,
  VERIFY_SUCCESS: 1.4,
};

const toRadians = (value: number): number => (value * Math.PI) / 180;

const haversineDistanceMeters = (
  first: { lat: number; lng: number },
  second: { lat: number; lng: number },
): number => {
  const earthRadiusMeters = 6_371_000;
  const latDelta = toRadians(second.lat - first.lat);
  const lngDelta = toRadians(second.lng - first.lng);

  const a =
    Math.sin(latDelta / 2) * Math.sin(latDelta / 2) +
    Math.cos(toRadians(first.lat)) *
      Math.cos(toRadians(second.lat)) *
      Math.sin(lngDelta / 2) *
      Math.sin(lngDelta / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
};

@Injectable()
export class RecommendationsService {
  private readonly env = parseEnvironment(process.env);

  constructor(private readonly prisma: PrismaService) {}

  async getRecommendations(
    user: JwtAccessPayload | undefined,
    input: RecommendationsRequestInput,
  ): Promise<{
    items: RecommendationLocationView[];
    source: 'ml' | 'fallback';
    modelVersion: string | null;
    fallbackReason: string | null;
  }> {
    const limit = input.limit ?? this.env.RECOMMENDATIONS_DEFAULT_LIMIT;

    const candidates = await this.fetchActiveCandidates(input.category, input.tags);
    if (candidates.length === 0) {
      return {
        items: [],
        source: 'fallback',
        modelVersion: null,
        fallbackReason: 'No active locations available.',
      };
    }

    const mlResult = await this.tryMlRecommendations(user, input, limit, candidates.map((item) => item.id));
    if (mlResult) {
      const ordered = this.orderByIds(candidates, mlResult.rankedLocationIds).slice(0, limit);
      if (ordered.length > 0) {
        return {
          items: ordered,
          source: 'ml',
          modelVersion: mlResult.modelVersion,
          fallbackReason: null,
        };
      }
    }

    const scored = await this.computeFallbackRanking(user, input, candidates);
    const ranked = scored
      .sort((first, second) => second.score - first.score)
      .slice(0, limit)
      .map((entry) => candidates.find((candidate) => candidate.id === entry.locationId))
      .filter((item): item is RecommendationLocationView => Boolean(item));

    return {
      items: ranked,
      source: 'fallback',
      modelVersion: null,
      fallbackReason: mlResult ? 'ML returned no valid matches.' : 'ML service unavailable.',
    };
  }

  private async fetchActiveCandidates(
    category?: string,
    tags?: string[],
  ): Promise<RecommendationLocationView[]> {
    const where: Prisma.LocationWhereInput = {
      status: LocationStatus.ACTIVE,
      ...(category ? { category } : {}),
    };

    const locations = await this.prisma.location.findMany({
      where,
      select: {
        id: true,
        publicId: true,
        name: true,
        addressText: true,
        lat: true,
        lng: true,
        category: true,
        tags: true,
        status: true,
        media: {
          where: {
            kind: MediaKind.COVER,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 1,
          select: {
            url: true,
          },
        },
      },
    });

    const reviewStats = await this.prisma.review.groupBy({
      by: ['locationId'],
      where: {
        locationId: {
          in: locations.map((item) => item.id),
        },
        status: ReviewStatus.VISIBLE,
      },
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    });

    const reviewStatsByLocation = new Map(
      reviewStats.map((item) => [
        item.locationId,
        {
          averageRating: Number(item._avg.rating ?? 0),
          reviewCount: item._count._all,
        },
      ]),
    );

    const normalizedRequestedTags = new Set((tags ?? []).map((tag) => tag.toLowerCase()));
    const mapped = locations.map((location) => {
      const stats = reviewStatsByLocation.get(location.id) ?? {
        averageRating: 0,
        reviewCount: 0,
      };

      return {
        id: location.id,
        publicId: location.publicId,
        name: location.name,
        addressText: location.addressText,
        lat: Number(location.lat),
        lng: Number(location.lng),
        category: location.category,
        tags: location.tags,
        status: location.status,
        coverUrl: location.media[0]?.url ?? null,
        averageRating: stats.averageRating,
        reviewCount: stats.reviewCount,
      };
    });

    if (normalizedRequestedTags.size === 0) {
      return mapped;
    }

    return mapped.filter((location) =>
      location.tags.some((tag) => normalizedRequestedTags.has(tag.toLowerCase())),
    );
  }

  private async tryMlRecommendations(
    user: JwtAccessPayload | undefined,
    input: RecommendationsRequestInput,
    limit: number,
    candidateIds: string[],
  ): Promise<{ rankedLocationIds: string[]; modelVersion: string | null } | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.env.ML_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${this.env.ML_SERVICE_URL}/recommendations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user?.sub,
          sessionId: input.sessionId,
          lat: input.lat,
          lng: input.lng,
          filters: {
            category: input.category,
            tags: input.tags ?? [],
            limit,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const body = (await response.json()) as {
        rankedLocationIds?: unknown;
        modelVersion?: string;
      };

      if (!Array.isArray(body.rankedLocationIds)) {
        return null;
      }

      const allowed = new Set(candidateIds);
      const rankedLocationIds = body.rankedLocationIds
        .filter((item): item is string => typeof item === 'string')
        .filter((id) => allowed.has(id));

      return {
        rankedLocationIds,
        modelVersion: body.modelVersion ?? null,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  private orderByIds(
    candidates: RecommendationLocationView[],
    orderedIds: string[],
  ): RecommendationLocationView[] {
    const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
    return orderedIds
      .map((id) => byId.get(id))
      .filter((candidate): candidate is RecommendationLocationView => Boolean(candidate));
  }

  private async computeFallbackRanking(
    user: JwtAccessPayload | undefined,
    input: RecommendationsRequestInput,
    candidates: RecommendationLocationView[],
  ): Promise<FallbackScoreEntry[]> {
    const locationIds = candidates.map((item) => item.id);

    const preferenceSources: Prisma.EventWhereInput[] = [];
    if (user?.sub) {
      preferenceSources.push({ userId: user.sub });
    }
    if (input.sessionId) {
      preferenceSources.push({ sessionId: input.sessionId });
    }

    const [popularityGroups, preferenceEvents] = await Promise.all([
      this.prisma.event.groupBy({
        by: ['locationId', 'eventType'],
        where: {
          locationId: {
            in: locationIds,
          },
          eventType: {
            in: [
              EventType.VIEW_LOCATION,
              EventType.CLICK_LOCATION,
              EventType.FAVORITE_ADD,
              EventType.FAVORITE_REMOVE,
              EventType.REVIEW_SUBMIT,
              EventType.VERIFY_SUCCESS,
            ],
          },
        },
        _count: {
          _all: true,
        },
      }),
      preferenceSources.length === 0
        ? Promise.resolve([])
        : this.prisma.event.findMany({
            where: {
              OR: preferenceSources,
              eventType: {
                in: [
                  EventType.VIEW_LOCATION,
                  EventType.CLICK_LOCATION,
                  EventType.FAVORITE_ADD,
                  EventType.FAVORITE_REMOVE,
                  EventType.REVIEW_SUBMIT,
                  EventType.VERIFY_SUCCESS,
                ],
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
            take: 400,
            select: {
              eventType: true,
              location: {
                select: {
                  category: true,
                  tags: true,
                },
              },
            },
          }),
    ]);

    const popularityByLocation = new Map<string, number>();
    for (const group of popularityGroups) {
      const weight = POPULARITY_WEIGHTS[group.eventType] ?? 0;
      popularityByLocation.set(
        group.locationId,
        (popularityByLocation.get(group.locationId) ?? 0) + group._count._all * weight,
      );
    }

    const maxPopularity = Math.max(1, ...Array.from(popularityByLocation.values()));

    const categoryPreferences = new Map<string, number>();
    const tagPreferences = new Map<string, number>();

    for (const event of preferenceEvents) {
      const weight = PREFERENCE_WEIGHTS[event.eventType] ?? 0;
      categoryPreferences.set(
        event.location.category,
        (categoryPreferences.get(event.location.category) ?? 0) + weight,
      );
      for (const tag of event.location.tags) {
        tagPreferences.set(tag, (tagPreferences.get(tag) ?? 0) + weight * 0.5);
      }
    }

    const maxCategoryPreference = Math.max(1, ...Array.from(categoryPreferences.values()));
    const maxTagPreference = Math.max(1, ...Array.from(tagPreferences.values()));

    const requestedTags = new Set((input.tags ?? []).map((tag) => tag.toLowerCase()));

    return candidates.map((candidate) => {
      const distance = haversineDistanceMeters(
        {
          lat: input.lat,
          lng: input.lng,
        },
        {
          lat: candidate.lat,
          lng: candidate.lng,
        },
      );

      const proximityScore = Math.max(0, 1 - Math.min(distance, 10_000) / 10_000);
      const popularityScore = Math.max(0, (popularityByLocation.get(candidate.id) ?? 0) / maxPopularity);

      const categoryPreference = Math.max(0, (categoryPreferences.get(candidate.category) ?? 0) / maxCategoryPreference);
      const tagPreferenceRaw = candidate.tags.reduce((sum, tag) => sum + (tagPreferences.get(tag) ?? 0), 0);
      const tagPreference = Math.max(0, tagPreferenceRaw / Math.max(1, maxTagPreference * 2));
      const preferenceScore = categoryPreference * 0.7 + tagPreference * 0.3;

      const categoryFilterScore = input.category ? (candidate.category === input.category ? 1 : 0) : 0.5;
      const matchingTags = candidate.tags.filter((tag) => requestedTags.has(tag.toLowerCase())).length;
      const tagFilterScore = requestedTags.size > 0 ? matchingTags / requestedTags.size : 0.5;
      const filterScore = categoryFilterScore * 0.6 + tagFilterScore * 0.4;

      const score =
        proximityScore * 0.35 + popularityScore * 0.3 + preferenceScore * 0.2 + filterScore * 0.15;

      return {
        locationId: candidate.id,
        score,
      };
    });
  }
}
