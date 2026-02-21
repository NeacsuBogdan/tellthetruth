import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { createChallengeSchema, issuePermitSchema, type CreateChallengeInput, type IssuePermitInput } from './verification.schemas';
import { VerificationService } from './verification.service';

class CreateChallengeDto {
  locationPublicId!: string;
}

class IssuePermitDto {
  challengeId!: string;
  userLat!: number;
  userLng!: number;
  pin?: string;
}

@ApiTags('verification')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller('verification')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post('challenge')
  @ApiBody({ type: CreateChallengeDto })
  @ApiCreatedResponse({ description: 'Verification challenge created.' })
  @ApiTooManyRequestsResponse({
    description: 'Too many verification challenge attempts.',
  })
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createChallenge(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(createChallengeSchema)) body: CreateChallengeInput,
  ) {
    return this.verificationService.createChallenge(user, body);
  }

  @Post('permit')
  @ApiBody({ type: IssuePermitDto })
  @ApiOkResponse({ description: 'One-time review permit issued.' })
  @ApiTooManyRequestsResponse({
    description: 'Too many verification permit attempts.',
  })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  issuePermit(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(issuePermitSchema)) body: IssuePermitInput,
  ) {
    return this.verificationService.issuePermit(user, body);
  }
}
