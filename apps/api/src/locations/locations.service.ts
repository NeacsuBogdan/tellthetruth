import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LocationStatus,
  MediaKind,
  Prisma,
  ReviewStatus,
  type Location,
  type LocationMedia,
} from '@prisma/client';
import type {
  ClaimLocationInput,
  CreateLocationInput,
  ListLocationsQuery,
  UpdateLocationInput,
  UploadMediaBodyInput,
} from './locations.schemas';
import type { JwtAccessPayload } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, type StorageProvider } from '../storage/storage-provider';

interface LocationWithMedia extends Location {
  media: LocationMedia[];
}

interface LocationReviewStats {
  averageRating: number;
  reviewCount: number;
}

export interface LocationMediaView {
  id: string;
  url: string;
  kind: MediaKind;
  createdAt: string;
}

export interface LocationView {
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
  ownerUserId: string | null;
  createdAt: string;
  media: LocationMediaView[];
  coverUrl: string | null;
  galleryUrls: string[];
  averageRating: number;
  reviewCount: number;
}

export interface PaginatedLocationResponse {
  items: LocationView[];
  page: number;
  pageSize: number;
  total: number;
}

const ALLOWED_MIME_TYPES = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);

const hasValidImageMagicBytes = (buffer: Buffer): boolean => {
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  return isJpeg || isPng || isWebp;
};

const slugify = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

const locationInclude = {
  media: {
    orderBy: {
      createdAt: 'desc',
    },
  },
} satisfies Prisma.LocationInclude;

const DEFAULT_REVIEW_STATS: LocationReviewStats = {
  averageRating: 0,
  reviewCount: 0,
};

@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: StorageProvider,
  ) {}

  async listPublicLocations(query: ListLocationsQuery): Promise<PaginatedLocationResponse> {
    const where: Prisma.LocationWhereInput = {
      status: LocationStatus.ACTIVE,
      ...(query.search
        ? {
            OR: [
              {
                name: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                addressText: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
      ...(query.category && query.category !== 'all'
        ? {
            category: query.category,
          }
        : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.location.findMany({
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
        include: locationInclude,
      }),
      this.prisma.location.count({ where }),
    ]);
    const reviewStatsByLocationId = await this.loadReviewStats(items.map((item) => item.id));

    return {
      items: items.map((item) => this.toLocationView(item, reviewStatsByLocationId.get(item.id))),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async getPublicLocation(publicId: string): Promise<LocationView> {
    const location = await this.prisma.location.findFirst({
      where: {
        publicId,
        status: LocationStatus.ACTIVE,
      },
      include: locationInclude,
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }
    const reviewStatsByLocationId = await this.loadReviewStats([location.id]);
    return this.toLocationView(location, reviewStatsByLocationId.get(location.id));
  }

  async listOwnedLocations(user: JwtAccessPayload, query: ListLocationsQuery): Promise<PaginatedLocationResponse> {
    const where: Prisma.LocationWhereInput = {
      ...(user.role === 'ADMIN'
        ? {}
        : {
            ownerUserId: user.sub,
          }),
      ...(query.search
        ? {
            OR: [
              {
                name: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                publicId: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
      ...(query.category && query.category !== 'all'
        ? {
            category: query.category,
          }
        : {}),
    };

    const skip = (query.page - 1) * query.pageSize;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.location.findMany({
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
        include: locationInclude,
      }),
      this.prisma.location.count({ where }),
    ]);
    const reviewStatsByLocationId = await this.loadReviewStats(items.map((item) => item.id));

    return {
      items: items.map((item) => this.toLocationView(item, reviewStatsByLocationId.get(item.id))),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async getOwnedLocationById(user: JwtAccessPayload, id: string): Promise<LocationView> {
    const location = await this.prisma.location.findUnique({
      where: { id },
      include: locationInclude,
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureCanManageLocation(user, location.ownerUserId);
    const reviewStatsByLocationId = await this.loadReviewStats([location.id]);
    return this.toLocationView(location, reviewStatsByLocationId.get(location.id));
  }

  async createLocation(user: JwtAccessPayload, input: CreateLocationInput): Promise<LocationView> {
    const publicId = await this.generatePublicId(input.name);
    const status =
      user.role === 'ADMIN' ? (input.status ?? LocationStatus.ACTIVE) : LocationStatus.PENDING;

    const location = await this.prisma.location.create({
      data: {
        publicId,
        name: input.name,
        description: input.description ?? null,
        addressText: input.addressText,
        lat: new Prisma.Decimal(input.lat),
        lng: new Prisma.Decimal(input.lng),
        category: input.category,
        tags: input.tags,
        ownerUserId: user.sub,
        status,
      },
      include: locationInclude,
    });

    return this.toLocationView(location);
  }

  async updateLocation(user: JwtAccessPayload, id: string, input: UpdateLocationInput): Promise<LocationView> {
    const existing = await this.prisma.location.findUnique({
      where: { id },
      include: locationInclude,
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureCanManageLocation(user, existing.ownerUserId);

    const location = await this.prisma.location.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.addressText !== undefined ? { addressText: input.addressText } : {}),
        ...(input.lat !== undefined ? { lat: new Prisma.Decimal(input.lat) } : {}),
        ...(input.lng !== undefined ? { lng: new Prisma.Decimal(input.lng) } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.status !== undefined && user.role === 'ADMIN' ? { status: input.status } : {}),
      },
      include: locationInclude,
    });

    return this.toLocationView(location);
  }

  async deleteLocation(user: JwtAccessPayload, id: string): Promise<{ success: true }> {
    const existing = await this.prisma.location.findUnique({
      where: { id },
      include: locationInclude,
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureCanManageLocation(user, existing.ownerUserId);

    await Promise.all(existing.media.map((media) => this.storageProvider.deleteByUrl(media.url)));

    await this.prisma.location.delete({
      where: { id },
    });

    return { success: true };
  }

  async claimLocation(user: JwtAccessPayload, input: ClaimLocationInput): Promise<LocationView> {
    const identifier = input.locationPublicId.trim();

    let location = await this.prisma.location.findUnique({
      where: {
        publicId: identifier,
      },
      include: locationInclude,
    });

    if (!location) {
      const exactNameMatches = await this.prisma.location.findMany({
        where: {
          name: {
            equals: identifier,
            mode: 'insensitive',
          },
        },
        include: locationInclude,
        take: 2,
      });

      if (exactNameMatches.length > 1) {
        throw new BadRequestException({
          code: 'LOCATION_NAME_AMBIGUOUS',
          message: 'Multiple locations share this name. Use the exact public ID instead.',
        });
      }

      location = exactNameMatches[0] ?? null;
    }

    if (!location) {
      const partialMatches = await this.prisma.location.findMany({
        where: {
          name: {
            contains: identifier,
            mode: 'insensitive',
          },
        },
        include: locationInclude,
        take: 6,
      });

      if (partialMatches.length === 1) {
        location = partialMatches[0] ?? null;
      }

      if (partialMatches.length > 1) {
        throw new BadRequestException({
          code: 'LOCATION_NAME_AMBIGUOUS',
          message: 'Multiple locations match this name fragment. Use a full name or public ID.',
          details: partialMatches.slice(0, 5).map((item) => ({
            publicId: item.publicId,
            name: item.name,
          })),
        });
      }
    }

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found by public ID or exact name.',
      });
    }

    if (location.ownerUserId && location.ownerUserId !== user.sub && user.role !== 'ADMIN') {
      throw new ConflictException({
        code: 'LOCATION_ALREADY_CLAIMED',
        message: 'Location is already claimed by another owner.',
      });
    }

    const updated = await this.prisma.location.update({
      where: {
        id: location.id,
      },
      data: {
        ownerUserId: user.sub,
      },
      include: locationInclude,
    });

    return this.toLocationView(updated);
  }

  async uploadLocationMedia(
    user: JwtAccessPayload,
    locationId: string,
    payload: UploadMediaBodyInput,
    file: Express.Multer.File | undefined,
  ): Promise<LocationView> {
    if (!file) {
      throw new BadRequestException({
        code: 'MEDIA_FILE_REQUIRED',
        message: 'File is required.',
      });
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !hasValidImageMagicBytes(file.buffer)) {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_FILE',
        message: 'Only valid jpeg/png/webp images are allowed.',
      });
    }

    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
      include: locationInclude,
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureCanManageLocation(user, location.ownerUserId);

    if (payload.kind === MediaKind.COVER) {
      const previousCoverItems = location.media.filter((item) => item.kind === MediaKind.COVER);
      await Promise.all(
        previousCoverItems.map(async (item) => {
          await this.storageProvider.deleteByUrl(item.url);
          await this.prisma.locationMedia.delete({
            where: { id: item.id },
          });
        }),
      );
    }

    const url = await this.storageProvider.saveImage({
      buffer: file.buffer,
      mimeType: file.mimetype,
    });

    await this.prisma.locationMedia.create({
      data: {
        locationId,
        kind: payload.kind,
        url,
      },
    });

    const updated = await this.prisma.location.findUnique({
      where: { id: locationId },
      include: locationInclude,
    });

    if (!updated) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    return this.toLocationView(updated);
  }

  async deleteLocationMedia(
    user: JwtAccessPayload,
    locationId: string,
    mediaId: string,
  ): Promise<{ success: true }> {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureCanManageLocation(user, location.ownerUserId);

    const media = await this.prisma.locationMedia.findFirst({
      where: {
        id: mediaId,
        locationId,
      },
    });

    if (!media) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Media not found.',
      });
    }

    await this.storageProvider.deleteByUrl(media.url);
    await this.prisma.locationMedia.delete({
      where: {
        id: mediaId,
      },
    });

    return { success: true };
  }

  private toLocationView(
    location: LocationWithMedia,
    reviewStats: LocationReviewStats = DEFAULT_REVIEW_STATS,
  ): LocationView {
    const media = location.media.map((item) => ({
      id: item.id,
      url: item.url,
      kind: item.kind,
      createdAt: item.createdAt.toISOString(),
    }));

    const cover = media.find((item) => item.kind === MediaKind.COVER) ?? null;
    const gallery = media.filter((item) => item.kind === MediaKind.GALLERY).map((item) => item.url);

    return {
      id: location.id,
      publicId: location.publicId,
      name: location.name,
      description: location.description,
      addressText: location.addressText,
      lat: Number(location.lat),
      lng: Number(location.lng),
      category: location.category,
      tags: location.tags,
      status: location.status,
      ownerUserId: location.ownerUserId,
      createdAt: location.createdAt.toISOString(),
      media,
      coverUrl: cover?.url ?? null,
      galleryUrls: gallery,
      averageRating: reviewStats.averageRating,
      reviewCount: reviewStats.reviewCount,
    };
  }

  private async loadReviewStats(locationIds: string[]): Promise<Map<string, LocationReviewStats>> {
    const stats = new Map<string, LocationReviewStats>();

    if (locationIds.length === 0) {
      return stats;
    }

    const grouped = await this.prisma.review.groupBy({
      by: ['locationId'],
      where: {
        locationId: {
          in: locationIds,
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

    for (const entry of grouped) {
      stats.set(entry.locationId, {
        averageRating: Number(entry._avg.rating ?? 0),
        reviewCount: entry._count._all,
      });
    }

    return stats;
  }

  private ensureCanManageLocation(user: JwtAccessPayload, ownerUserId: string | null): void {
    if (user.role === 'ADMIN') {
      return;
    }

    if (user.role !== 'OWNER') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only owners or admins can manage locations.',
      });
    }

    if (!ownerUserId || ownerUserId !== user.sub) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not the owner of this location.',
      });
    }
  }

  private async generatePublicId(name: string): Promise<string> {
    const baseSlug = slugify(name) || 'location';

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const suffix = randomUUID().slice(0, 6).toLowerCase();
      const candidate = `${baseSlug}-${suffix}`;
      const existing = await this.prisma.location.findUnique({
        where: { publicId: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }

    throw new Error('Failed to generate unique location public id');
  }
}
