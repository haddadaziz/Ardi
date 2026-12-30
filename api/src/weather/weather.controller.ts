import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { WeatherDto } from './weather.dto.js';
import { WeatherService } from './weather.service.js';

@ApiTags('Météo')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'Pas encore d’exploitation (NO_FARM)',
})
@Controller('weather')
export class WeatherController {
  constructor(private readonly weather: WeatherService) {}

  @Get()
  @ApiOperation({
    summary: 'Prévisions, alertes et conseils pour chaque lieu',
    description:
      'Les alertes sont recalculées à chaque lecture, selon la culture et son stade.',
  })
  @ApiOkResponse({ type: WeatherDto })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'WEATHER_UNAVAILABLE : Open-Meteo ne répond pas',
  })
  read(@FarmId() farmId: string): Promise<WeatherDto> {
    return this.weather.read(farmId);
  }
}
