import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalAccessTokenGuard } from '../auth/guards/optional-access-token.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { captureEventSchema, type CaptureEventInput } from './events.schemas';
import { EventsService } from './events.service';

class CaptureEventBodyDto {
  eventType!: 'VIEW_LOCATION' | 'CLICK_LOCATION' | 'FAVORITE_ADD' | 'FAVORITE_REMOVE' | 'REVIEW_SUBMIT' | 'VERIFY_SUCCESS';
  locationPublicId!: string;
  sessionId?: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}

@ApiTags('events')
@ApiBearerAuth()
@UseGuards(OptionalAccessTokenGuard)
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @ApiBody({ type: CaptureEventBodyDto })
  @ApiCreatedResponse({ description: 'Event captured.' })
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  capture(
    @Req() request: { user?: JwtAccessPayload },
    @Body(new ZodValidationPipe(captureEventSchema)) body: CaptureEventInput,
  ) {
    return this.eventsService.captureEvent(request.user, body);
  }
}

