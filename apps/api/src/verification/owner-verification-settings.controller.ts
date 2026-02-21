import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  rotatePinSchema,
  type RotatePinInput,
  type UpdateVerificationSettingsInput,
  updateVerificationSettingsSchema,
} from './verification.schemas';
import { VerificationService } from './verification.service';

class UpdateSettingsDto {
  pinModeEnabled!: boolean;
}

class RotatePinDto {
  pin?: string;
  rotateInHours!: number;
}

@ApiTags('owner-location-verification-settings')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.OWNER, UserRole.ADMIN)
@Controller('owner/locations/:id/verification-settings')
export class OwnerVerificationSettingsController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get()
  @ApiOkResponse({
    description: 'Get verification settings for an owned location.',
  })
  getSettings(@CurrentUser() user: JwtAccessPayload, @Param('id') locationId: string) {
    return this.verificationService.getOwnerSettings(user, locationId);
  }

  @Patch()
  @ApiBody({ type: UpdateSettingsDto })
  @ApiOkResponse({
    description: 'Update pin mode enabled/disabled for owned location.',
  })
  updateSettings(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') locationId: string,
    @Body(new ZodValidationPipe(updateVerificationSettingsSchema)) body: UpdateVerificationSettingsInput,
  ) {
    return this.verificationService.updateOwnerSettings(user, locationId, body);
  }

  @Post('rotate-pin')
  @ApiBody({ type: RotatePinDto })
  @ApiOkResponse({
    description: 'Rotate verification PIN for owned location.',
  })
  rotatePin(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') locationId: string,
    @Body(new ZodValidationPipe(rotatePinSchema)) body: RotatePinInput,
  ) {
    return this.verificationService.rotateOwnerPin(user, locationId, body);
  }
}
