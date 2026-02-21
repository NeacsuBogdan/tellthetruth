import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { JwtAccessPayload } from '../auth/auth.types';
import { OptionalAccessTokenGuard } from '../auth/guards/optional-access-token.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  recommendationsRequestSchema,
  type RecommendationsRequestInput,
} from './recommendations.schemas';
import { RecommendationsService } from './recommendations.service';

class RecommendationsRequestBodyDto {
  lat!: number;
  lng!: number;
  sessionId?: string;
  limit?: number;
  category?: string;
  tags?: string[];
}

@ApiTags('recommendations')
@ApiBearerAuth()
@UseGuards(OptionalAccessTokenGuard)
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendationsService: RecommendationsService) {}

  @Post()
  @HttpCode(200)
  @ApiBody({ type: RecommendationsRequestBodyDto })
  @ApiOkResponse({ description: 'Returns ranked recommendations from ML or fallback scoring.' })
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  list(
    @Req() request: { user?: JwtAccessPayload },
    @Body(new ZodValidationPipe(recommendationsRequestSchema)) body: RecommendationsRequestInput,
  ) {
    return this.recommendationsService.getRecommendations(request.user, body);
  }
}
