import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { OwnerAnalyticsService } from './owner-analytics.service';

@ApiTags('owner-analytics')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.OWNER, UserRole.ADMIN)
@Controller('owner')
export class OwnerAnalyticsController {
  constructor(private readonly ownerAnalyticsService: OwnerAnalyticsService) {}

  @Get('analytics')
  @ApiOkResponse({ description: 'Owner dashboard analytics.' })
  getOwnerAnalytics(@CurrentUser() user: JwtAccessPayload) {
    return this.ownerAnalyticsService.getOwnerAnalytics(user);
  }

  @Get('locations/:id/analytics')
  @ApiOkResponse({ description: 'Owner analytics for one location.' })
  getOwnerLocationAnalytics(@CurrentUser() user: JwtAccessPayload, @Param('id') id: string) {
    return this.ownerAnalyticsService.getOwnerLocationAnalytics(user, id);
  }
}

