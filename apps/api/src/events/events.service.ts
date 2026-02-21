import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventType, type Prisma } from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import type { CaptureEventInput } from './events.schemas';

export interface EventView {
  id: string;
  eventType: EventType;
  locationId: string;
  locationPublicId: string;
  userId: string | null;
  sessionId: string | null;
  dedupeKey: string | null;
  createdAt: string;
}

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  async captureEvent(user: JwtAccessPayload | undefined, input: CaptureEventInput): Promise<EventView> {
    if (!user && !input.sessionId) {
      throw new BadRequestException({
        code: 'EVENT_SESSION_REQUIRED',
        message: 'sessionId is required for anonymous event tracking.',
      });
    }

    const location = await this.prisma.location.findUnique({
      where: {
        publicId: input.locationPublicId,
      },
      select: {
        id: true,
        publicId: true,
      },
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found for event tracking.',
      });
    }

    const event = await this.createOrReuseEvent({
      userId: user?.sub,
      sessionId: input.sessionId,
      eventType: input.eventType,
      locationId: location.id,
      dedupeKey: input.dedupeKey,
      metadata: input.metadata,
    });

    return {
      id: event.id,
      eventType: event.eventType,
      locationId: event.locationId,
      locationPublicId: location.publicId,
      userId: event.userId,
      sessionId: event.sessionId,
      dedupeKey: event.dedupeKey,
      createdAt: event.createdAt.toISOString(),
    };
  }

  async recordSystemEvent(input: {
    eventType: EventType;
    locationId: string;
    userId?: string;
    dedupeKey?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.createOrReuseEvent({
      userId: input.userId,
      eventType: input.eventType,
      locationId: input.locationId,
      dedupeKey: input.dedupeKey,
      metadata: input.metadata,
    });
  }

  private async createOrReuseEvent(input: {
    userId?: string;
    sessionId?: string;
    eventType: EventType;
    locationId: string;
    dedupeKey?: string;
    metadata?: Record<string, unknown>;
  }) {
    const data = {
      userId: input.userId ?? null,
      sessionId: input.sessionId ?? null,
      eventType: input.eventType,
      locationId: input.locationId,
      dedupeKey: input.dedupeKey ?? null,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
    };

    if (input.dedupeKey) {
      return this.prisma.event.upsert({
        where: {
          dedupeKey: input.dedupeKey,
        },
        update: {},
        create: data,
      });
    }

    return this.prisma.event.create({
      data,
    });
  }
}

