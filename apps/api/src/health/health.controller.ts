import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { HealthResponse, HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOkResponse({
    description: 'Service health status',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        timestamp: { type: 'string', example: '2026-02-21T09:00:00.000Z' },
        uptimeSeconds: { type: 'number', example: 120 },
      },
      required: ['status', 'timestamp', 'uptimeSeconds'],
    },
  })
  getHealth(): HealthResponse {
    return this.healthService.getHealth();
  }
}
