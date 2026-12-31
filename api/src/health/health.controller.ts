import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { PrismaService } from '../database/prisma.service.js';
import { HealthDto } from './health.dto.js';

@Public()
@ApiTags('État de l’API')
@Controller('health')
export class HealthController {
  constructor(private readonly database: PrismaService) {}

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
