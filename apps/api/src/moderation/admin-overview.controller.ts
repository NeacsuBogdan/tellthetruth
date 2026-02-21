import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ModerationService } from './moderation.service';

@ApiTags('admin-overview')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminOverviewController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('overview')
  @ApiOkResponse({ description: 'Get admin overview metrics.' })
  getOverview() {
    return this.moderationService.getAdminOverview();
  }
}

