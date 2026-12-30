import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import {
  HarvestLotDto,
  HarvestsQueryDto,
  SaveHarvestDto,
} from './harvest.dto.js';
import { HarvestsService } from './harvests.service.js';

/** What the farm earns is for its manager. */
const seesPrices = ({ role }: User) => role === 'MANAGER';

@ApiTags('Récoltes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller()
export class HarvestsController {
  constructor(private readonly harvests: HarvestsService) {}

  @Get('harvests')
  @ApiOperation({
    summary: 'Lots de récolte, du plus récent au plus ancien',
    description: 'Tous ceux de l’exploitation, ou ceux d’une parcelle.',
  })
  @ApiOkResponse({ type: [HarvestLotDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async findAll(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Query() query: HarvestsQueryDto,
  ): Promise<HarvestLotDto[]> {
    const lots = await this.harvests.findAll(farmId, query);
    return lots.map((lot) => HarvestLotDto.from(lot, seesPrices(user)));
  }

  @Get('harvests/:id')
  @ApiOperation({ summary: 'Un lot de récolte' })
  @ApiOkResponse({ type: HarvestLotDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HarvestLotDto> {
    const lot = await this.harvests.find(farmId, id);
    return HarvestLotDto.from(lot, seesPrices(user));
  }

  @Post('parcels/:parcelId/harvests')
  @ApiOperation({
    summary: 'Déclare un lot de récolte',
    description:
      'Refusé tant que le délai avant récolte (DAR) d’un traitement n’est pas terminé à la date de la récolte.',
  })
  @ApiCreatedResponse({ type: HarvestLotDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'DAR_ACTIVE, NO_CROP_ON_DAY ou PARCEL_ARCHIVED',
  })
  async create(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Body() dto: SaveHarvestDto,
  ): Promise<HarvestLotDto> {
    const lot = await this.harvests.create(user, farmId, parcelId, dto);
    return HarvestLotDto.from(lot, seesPrices(user));
  }

  @Put('harvests/:id')
  @ApiOperation({
    summary: 'Corrige un lot de récolte',
    description: 'Mêmes contrôles qu’à la déclaration.',
  })
  @ApiOkResponse({ type: HarvestLotDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'DAR_ACTIVE, NO_CROP_ON_DAY ou PARCEL_ARCHIVED',
  })
  async update(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveHarvestDto,
  ): Promise<HarvestLotDto> {
    const lot = await this.harvests.update(user, farmId, id, dto);
    return HarvestLotDto.from(lot, seesPrices(user));
  }

  @Roles('MANAGER')
  @Delete('harvests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprime un lot déclaré par erreur' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.harvests.remove(farmId, id);
  }
}
