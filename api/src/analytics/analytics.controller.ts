import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { AnalyticsService } from './analytics.service.js';
import {
  ProfitabilityDto,
  ProfitabilityQueryDto,
} from './profitability.dto.js';

/** What the farm spends and earns is for its manager. */
@ApiTags('Rentabilité')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Roles('MANAGER')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('profitability')
  @ApiOperation({
    summary:
      'Coûts, recettes et marge des cultures et des troupeaux sur une campagne',
    description:
      'Par parcelle, par culture et par troupeau. Une culture annuelle compte en entier dans la campagne de sa dernière récolte, un verger ou un troupeau au jour de chaque dépense et de chaque récolte.',
  })
  @ApiOkResponse({ type: ProfitabilityDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  find(
    @FarmId() farmId: string,
    @Query() { season }: ProfitabilityQueryDto,
  ): Promise<ProfitabilityDto> {
    return this.analytics.findProfitability(farmId, season);
  }
}
