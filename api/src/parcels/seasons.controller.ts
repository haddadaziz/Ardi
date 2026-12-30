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
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { ParcelDto } from './parcel.dto.js';
import {
  NextCropDto,
  NextCropsDto,
  NextSeasonDto,
  PastSeasonDto,
  SuggestionDto,
} from './season.dto.js';
import { SeasonsService } from './seasons.service.js';

@ApiTags('Rotation des cultures')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@Controller('parcels/:parcelId')
export class SeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  @Get('next-crops')
  @ApiOperation({
    summary: 'Cultures conseillées pour la suite, et alerte de chaque culture',
  })
  @ApiOkResponse({ type: NextCropsDto })
  async findNextCrops(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
  ): Promise<NextCropsDto> {
    const next = await this.seasons.findNextCrops(farmId, parcelId);
    return {
      suggestions: next.suggestions.map((crop) => SuggestionDto.from(crop)),
      crops: next.crops.map((crop) => NextCropDto.from(crop)),
    };
  }

  @Roles('MANAGER')
  @Post('next-season')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Termine la culture en place et commence la suivante',
    description:
      'Une culture répétée est acceptée : la réponse contient l’alerte de monoculture.',
  })
  @ApiOkResponse({ type: ParcelDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou SEASON_OVERLAP',
  })
  async startNext(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Body() dto: NextSeasonDto,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.seasons.startNext(farmId, parcelId, dto));
  }

  @Roles('MANAGER')
  @Post('seasons')
  @ApiOperation({ summary: 'Ajoute une saison passée à l’historique' })
  @ApiCreatedResponse({ type: ParcelDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou SEASON_OVERLAP',
  })
  async addPast(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Body() dto: PastSeasonDto,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.seasons.addPast(farmId, parcelId, dto));
  }

  @Roles('MANAGER')
  @Put('seasons/:id')
  @ApiOperation({ summary: 'Corrige une saison passée' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou SEASON_OVERLAP',
  })
  async updatePast(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PastSeasonDto,
  ): Promise<ParcelDto> {
    return ParcelDto.from(
      await this.seasons.updatePast(farmId, parcelId, id, dto),
    );
  }

  @Roles('MANAGER')
  @Delete('seasons/:id')
  @ApiOperation({ summary: 'Retire une saison passée saisie par erreur' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou CROP_IN_USE',
  })
  async removePast(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.seasons.removePast(farmId, parcelId, id));
  }
}
