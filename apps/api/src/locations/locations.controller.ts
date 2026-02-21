import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { LocationsService } from './locations.service';

@ApiTags('locations')
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get()
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          publicId: { type: 'string' },
          name: { type: 'string' },
          status: { type: 'string', enum: ['PENDING', 'ACTIVE', 'HIDDEN'] },
        },
        required: ['id', 'publicId', 'name', 'status'],
      },
    },
  })
  list() {
    return this.locationsService.list();
  }
}
