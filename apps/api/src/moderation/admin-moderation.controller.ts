import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  listModerationQueueQuerySchema,
  moderationActionOptionalBodySchema,
  type ListModerationQueueQuery,
  type ModerationActionBody,
} from './moderation.schemas';
import { ModerationService } from './moderation.service';

class ModerationActionBodyDto {
  reason?: string;
}

@ApiTags('admin-moderation')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/moderation')
export class AdminModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('reports')
  @ApiOkResponse({ description: 'List moderation queue items from reports.' })
  listReports(
    @Query(new ZodValidationPipe(listModerationQueueQuerySchema)) query: ListModerationQueueQuery,
  ) {
    return this.moderationService.listModerationQueue(query);
  }

  @Post('reviews/:reviewId/hide')
  @ApiBody({ type: ModerationActionBodyDto, required: false })
  @ApiOkResponse({ description: 'Hide review.' })
  hideReview(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('reviewId') reviewId: string,
    @Body(new ZodValidationPipe(moderationActionOptionalBodySchema)) body: ModerationActionBody,
  ) {
    return this.moderationService.hideReview(actor, reviewId, body);
  }

  @Post('reviews/:reviewId/unhide')
  @ApiBody({ type: ModerationActionBodyDto, required: false })
  @ApiOkResponse({ description: 'Unhide review.' })
  unhideReview(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('reviewId') reviewId: string,
    @Body(new ZodValidationPipe(moderationActionOptionalBodySchema)) body: ModerationActionBody,
  ) {
    return this.moderationService.unhideReview(actor, reviewId, body);
  }

  @Delete('reviews/:reviewId')
  @ApiBody({ type: ModerationActionBodyDto, required: false })
  @ApiOkResponse({ description: 'Delete review.' })
  deleteReview(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('reviewId') reviewId: string,
    @Body(new ZodValidationPipe(moderationActionOptionalBodySchema)) body: ModerationActionBody,
  ) {
    return this.moderationService.deleteReview(actor, reviewId, body);
  }

  @Post('locations/:locationId/hide')
  @ApiBody({ type: ModerationActionBodyDto, required: false })
  @ApiOkResponse({ description: 'Hide location.' })
  hideLocation(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('locationId') locationId: string,
    @Body(new ZodValidationPipe(moderationActionOptionalBodySchema)) body: ModerationActionBody,
  ) {
    return this.moderationService.hideLocation(actor, locationId, body);
  }

  @Post('locations/:locationId/unhide')
  @ApiBody({ type: ModerationActionBodyDto, required: false })
  @ApiOkResponse({ description: 'Unhide location.' })
  unhideLocation(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('locationId') locationId: string,
    @Body(new ZodValidationPipe(moderationActionOptionalBodySchema)) body: ModerationActionBody,
  ) {
    return this.moderationService.unhideLocation(actor, locationId, body);
  }
}

