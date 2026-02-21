import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { createReportSchema, type CreateReportInput } from './moderation.schemas';
import { ModerationService } from './moderation.service';

class CreateReportBodyDto {
  targetType!: 'LOCATION' | 'REVIEW';
  targetId!: string;
  reason!: string;
}

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly moderationService: ModerationService) {}

  @Post()
  @ApiBody({ type: CreateReportBodyDto })
  @ApiCreatedResponse({ description: 'Report submitted.' })
  @ApiTooManyRequestsResponse({
    description: 'Too many report submissions. Please try again later.',
  })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportInput,
  ) {
    return this.moderationService.submitReport(user, body);
  }
}

