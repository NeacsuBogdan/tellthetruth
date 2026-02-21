import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { listLocationsQuerySchema, type ListLocationsQuery } from './locations.schemas';
import { LocationsService } from './locations.service';

@ApiTags('locations')
@Controller('locations')
export class PublicLocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get()
  @ApiOkResponse({
    description: 'List active locations with pagination.',
  })
  list(@Query(new ZodValidationPipe(listLocationsQuerySchema)) query: ListLocationsQuery) {
    return this.locationsService.listPublicLocations(query);
  }

  @Get(':publicId')
  @ApiOkResponse({
    description: 'Get active location details by public ID.',
  })
  getByPublicId(@Param('publicId') publicId: string) {
    return this.locationsService.getPublicLocation(publicId);
  }
}
