import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { LocationStatus, MediaKind, UserRole } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  claimLocationSchema,
  createLocationSchema,
  listLocationsQuerySchema,
  type ClaimLocationInput,
  type CreateLocationInput,
  type ListLocationsQuery,
  type UpdateLocationInput,
  type UploadMediaBodyInput,
  updateLocationSchema,
  uploadMediaBodySchema,
} from './locations.schemas';
import { LocationsService } from './locations.service';

const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

class CreateLocationBodyDto {
  name!: string;
  description?: string;
  addressText!: string;
  lat!: number;
  lng!: number;
  category!: string;
  tags!: string[];
  status?: LocationStatus;
}

class UpdateLocationBodyDto {
  name?: string;
  description?: string;
  addressText?: string;
  lat?: number;
  lng?: number;
  category?: string;
  tags?: string[];
  status?: LocationStatus;
}

class ClaimLocationBodyDto {
  locationPublicId!: string;
}

class UploadMediaBodyDto {
  kind!: MediaKind;
  file!: unknown;
}

@ApiTags('owner-locations')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.OWNER, UserRole.ADMIN)
@Controller('owner/locations')
export class OwnerLocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get()
  @ApiOkResponse({ description: 'List owner/admin managed locations.' })
  list(
    @CurrentUser() user: JwtAccessPayload,
    @Query(new ZodValidationPipe(listLocationsQuerySchema)) query: ListLocationsQuery,
  ) {
    return this.locationsService.listOwnedLocations(user, query);
  }

  @Post()
  @ApiBody({ type: CreateLocationBodyDto })
  @ApiOkResponse({ description: 'Create a location as owner/admin.' })
  create(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(createLocationSchema)) body: CreateLocationInput,
  ) {
    return this.locationsService.createLocation(user, body);
  }

  @Post('claim')
  @ApiBody({ type: ClaimLocationBodyDto })
  @ApiOkResponse({ description: 'Claim an existing location.' })
  claim(
    @CurrentUser() user: JwtAccessPayload,
    @Body(new ZodValidationPipe(claimLocationSchema)) body: ClaimLocationInput,
  ) {
    return this.locationsService.claimLocation(user, body);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Get a managed location by internal id.' })
  getById(@CurrentUser() user: JwtAccessPayload, @Param('id') id: string) {
    return this.locationsService.getOwnedLocationById(user, id);
  }

  @Patch(':id')
  @ApiBody({ type: UpdateLocationBodyDto })
  @ApiOkResponse({ description: 'Update managed location.' })
  update(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateLocationSchema)) body: UpdateLocationInput,
  ) {
    return this.locationsService.updateLocation(user, id, body);
  }

  @Delete(':id')
  @ApiOkResponse({ description: 'Delete managed location and attached media.' })
  delete(@CurrentUser() user: JwtAccessPayload, @Param('id') id: string) {
    return this.locationsService.deleteLocation(user, id);
  }

  @Post(':id/media')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    type: UploadMediaBodyDto,
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many upload attempts. Please try again later.',
  })
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_MEDIA_BYTES,
      },
      fileFilter: (_request, file, callback) => {
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedMimeTypes.includes(file.mimetype)) {
          callback(
            new BadRequestException({
              code: 'INVALID_MEDIA_MIME_TYPE',
              message: 'Only jpeg/png/webp image uploads are allowed.',
            }),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  @ApiOkResponse({ description: 'Upload media to a managed location.' })
  uploadMedia(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(uploadMediaBodySchema)) body: UploadMediaBodyInput,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.locationsService.uploadLocationMedia(user, id, body, file);
  }

  @Delete(':id/media/:mediaId')
  @ApiOkResponse({ description: 'Delete location media.' })
  deleteMedia(
    @CurrentUser() user: JwtAccessPayload,
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
  ) {
    return this.locationsService.deleteLocationMedia(user, id, mediaId);
  }
}
