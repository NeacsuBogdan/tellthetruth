import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LocationStatus, ReviewPermitMethod } from '@prisma/client';
import * as argon2 from 'argon2';
import type { JwtAccessPayload } from '../auth/auth.types';
import { parseEnvironment } from '../config/env.schema';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateChallengeInput,
  IssuePermitInput,
  RotatePinInput,
  UpdateVerificationSettingsInput,
} from './verification.schemas';
import { generatePinCode, haversineDistanceMeters } from './verification.utils';

export interface VerificationSettingsView {
  locationId: string;
  pinModeEnabled: boolean;
  hasPin: boolean;
  pinRotatesAt: string | null;
}

export interface ChallengeResponse {
  challengeId: string;
  expiresAt: string;
  locationPublicId: string;
}

export interface PermitResponse {
  permitId: string;
  expiresAt: string;
  method: 'GPS' | 'GPS+PIN';
  distanceMeters: number;
  locationId: string;
  locationPublicId: string;
}

@Injectable()
export class VerificationService {
  private readonly env = parseEnvironment(process.env);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsService: EventsService,
  ) {}

  async createChallenge(_user: JwtAccessPayload, input: CreateChallengeInput): Promise<ChallengeResponse> {
    const location = await this.prisma.location.findFirst({
      where: {
        publicId: input.locationPublicId,
        status: LocationStatus.ACTIVE,
      },
    });

    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found or inactive.',
      });
    }

    const expiresAt = new Date(Date.now() + this.env.VERIFICATION_CHALLENGE_TTL_SECONDS * 1000);
    const challenge = await this.prisma.verificationChallenge.create({
      data: {
        locationId: location.id,
        nonce: randomUUID(),
        expiresAt,
      },
    });

    return {
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt.toISOString(),
      locationPublicId: location.publicId,
    };
  }

  async issuePermit(user: JwtAccessPayload, input: IssuePermitInput): Promise<PermitResponse> {
    const challenge = await this.prisma.verificationChallenge.findUnique({
      where: {
        id: input.challengeId,
      },
      include: {
        location: {
          include: {
            verificationSettings: true,
          },
        },
      },
    });

    if (!challenge || challenge.expiresAt <= new Date()) {
      throw new BadRequestException({
        code: 'CHALLENGE_INVALID',
        message: 'Challenge is invalid or expired.',
      });
    }

    if (challenge.location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'LOCATION_NOT_ACTIVE',
        message: 'Location is not active for verification.',
      });
    }

    const distanceMeters = haversineDistanceMeters(
      {
        lat: input.userLat,
        lng: input.userLng,
      },
      {
        lat: Number(challenge.location.lat),
        lng: Number(challenge.location.lng),
      },
    );

    let method: ReviewPermitMethod;
    if (distanceMeters <= this.env.VERIFICATION_MAX_DISTANCE_METERS) {
      method = ReviewPermitMethod.GPS;
    } else {
      const settings = await this.ensureSettings(challenge.location.id);

      if (distanceMeters > this.env.VERIFICATION_PIN_FALLBACK_MAX_DISTANCE_METERS) {
        throw new BadRequestException({
          code: 'VERIFICATION_DISTANCE_EXCEEDED',
          message: 'You are too far from this location to verify.',
        });
      }

      if (!settings.pinModeEnabled || !settings.currentPinHash) {
        throw new BadRequestException({
          code: 'VERIFICATION_TOO_FAR',
          message: 'Move closer to the location or use a location with PIN fallback enabled.',
        });
      }

      if (!input.pin) {
        throw new BadRequestException({
          code: 'PIN_REQUIRED',
          message: 'PIN is required for fallback verification.',
        });
      }

      const validPin = await argon2.verify(settings.currentPinHash, input.pin);
      if (!validPin) {
        throw new BadRequestException({
          code: 'INVALID_PIN',
          message: 'PIN is invalid.',
        });
      }

      method = ReviewPermitMethod.GPS_PIN;
    }

    const permit = await this.prisma.reviewPermit.create({
      data: {
        userId: user.sub,
        locationId: challenge.locationId,
        expiresAt: new Date(Date.now() + this.env.VERIFICATION_PERMIT_TTL_SECONDS * 1000),
        method,
      },
    });

    await this.prisma.verificationChallenge.delete({
      where: {
        id: challenge.id,
      },
    });

    await this.eventsService.recordSystemEvent({
      eventType: 'VERIFY_SUCCESS',
      userId: user.sub,
      locationId: challenge.locationId,
      dedupeKey: `verify:${permit.id}`,
      metadata: {
        method: method === ReviewPermitMethod.GPS ? 'GPS' : 'GPS+PIN',
        source: 'server',
      },
    });

    return {
      permitId: permit.id,
      expiresAt: permit.expiresAt.toISOString(),
      method: method === ReviewPermitMethod.GPS ? 'GPS' : 'GPS+PIN',
      distanceMeters: Math.round(distanceMeters),
      locationId: challenge.location.id,
      locationPublicId: challenge.location.publicId,
    };
  }

  async getOwnerSettings(user: JwtAccessPayload, locationId: string): Promise<VerificationSettingsView> {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });
    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }

    this.ensureOwnerAccess(user, location.ownerUserId);
    const settings = await this.ensureSettings(locationId);
    return this.toSettingsView(settings);
  }

  async updateOwnerSettings(
    user: JwtAccessPayload,
    locationId: string,
    input: UpdateVerificationSettingsInput,
  ): Promise<VerificationSettingsView> {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });
    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }
    this.ensureOwnerAccess(user, location.ownerUserId);

    const settings = await this.ensureSettings(locationId);
    const updated = await this.prisma.locationVerificationSettings.update({
      where: {
        locationId: settings.locationId,
      },
      data: {
        pinModeEnabled: input.pinModeEnabled,
      },
    });

    return this.toSettingsView(updated);
  }

  async rotateOwnerPin(
    user: JwtAccessPayload,
    locationId: string,
    input: RotatePinInput,
  ): Promise<VerificationSettingsView & { pin: string }> {
    const location = await this.prisma.location.findUnique({
      where: { id: locationId },
    });
    if (!location) {
      throw new NotFoundException({
        code: 'LOCATION_NOT_FOUND',
        message: 'Location not found.',
      });
    }
    this.ensureOwnerAccess(user, location.ownerUserId);

    const pin = input.pin ?? generatePinCode();
    const pinHash = await argon2.hash(pin);
    const pinRotatesAt = new Date(Date.now() + input.rotateInHours * 60 * 60 * 1000);

    const settings = await this.ensureSettings(locationId);
    const updated = await this.prisma.locationVerificationSettings.update({
      where: {
        locationId: settings.locationId,
      },
      data: {
        pinModeEnabled: true,
        currentPinHash: pinHash,
        pinRotatesAt,
      },
    });

    return {
      ...this.toSettingsView(updated),
      pin,
    };
  }

  private ensureOwnerAccess(user: JwtAccessPayload, ownerUserId: string | null): void {
    if (user.role === 'ADMIN') {
      return;
    }
    if (user.role !== 'OWNER') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only owners/admins can configure verification settings.',
      });
    }
    if (!ownerUserId || ownerUserId !== user.sub) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not own this location.',
      });
    }
  }

  private async ensureSettings(locationId: string) {
    const existing = await this.prisma.locationVerificationSettings.findUnique({
      where: { locationId },
    });
    if (existing) {
      return existing;
    }

    return this.prisma.locationVerificationSettings.create({
      data: {
        locationId,
        pinModeEnabled: false,
      },
    });
  }

  private toSettingsView(settings: {
    locationId: string;
    pinModeEnabled: boolean;
    currentPinHash: string | null;
    pinRotatesAt: Date | null;
  }): VerificationSettingsView {
    return {
      locationId: settings.locationId,
      pinModeEnabled: settings.pinModeEnabled,
      hasPin: Boolean(settings.currentPinHash),
      pinRotatesAt: settings.pinRotatesAt ? settings.pinRotatesAt.toISOString() : null,
    };
  }
}
