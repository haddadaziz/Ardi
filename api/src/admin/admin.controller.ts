import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import {
  AccountPageDto,
  AccountQueryDto,
  FarmPageDto,
  FarmQueryDto,
  OverviewDto,
  SupervisedFarmDetailDto,
} from './admin.dto.js';
import { AdminService } from './admin.service.js';

/** Read only: no route here changes anything. */
@ApiTags('Supervision')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Chiffres de toute la plateforme' })
  @ApiOkResponse({ type: OverviewDto })
  overview(): Promise<OverviewDto> {
    return this.admin.overview();
  }

  @Get('farms')
  @ApiOperation({ summary: 'Exploitations, la plus récente en premier' })
  @ApiOkResponse({ type: FarmPageDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  findFarms(@Query() query: FarmQueryDto): Promise<FarmPageDto> {
    return this.admin.findFarms(query);
  }

  @Get('farms/:id')
  @ApiOperation({
    summary: 'Une exploitation et son équipe',
    description:
      'Sans prix, marge, quantité récoltée ni position : ils restent à l’exploitation.',
  })
  @ApiOkResponse({ type: SupervisedFarmDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  findFarm(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SupervisedFarmDetailDto> {
    return this.admin.findFarm(id);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Comptes, le plus récent en premier' })
  @ApiOkResponse({ type: AccountPageDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  findAccounts(@Query() query: AccountQueryDto): Promise<AccountPageDto> {
    return this.admin.findAccounts(query);
  }
}
