import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { DatabaseService } from '../database/database.service.js';
import { HealthDto } from './health.dto.js';

@ApiTags('Santé')
@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({
    summary: "Vérifie que l'API et la base de données répondent",
  })
  @ApiOkResponse({ type: HealthDto })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'La base de données ne répond pas (DATABASE_UNAVAILABLE)',
  })
  async check(): Promise<HealthDto> {
    if (!(await this.database.isReachable())) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database unavailable',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
