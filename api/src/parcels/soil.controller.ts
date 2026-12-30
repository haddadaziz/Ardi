import {
  Body,
  Controller,
  Delete,
  Get,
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import {
  SaveSoilAnalysisDto,
  SoilAnalysesDto,
  SoilAnalysisDto,
  SoilQueryDto,
} from './soil.dto.js';
import { type ParcelSoil, SoilService } from './soil.service.js';

@ApiTags('Analyses de sol')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@ApiBadRequestResponse({ type: ErrorResponseDto })
@Controller('parcels/:parcelId/soil-analyses')
export class SoilController {
  constructor(private readonly soil: SoilService) {}

  @Get()
  @ApiOperation({
    summary: 'Analyses de sol, comparées aux besoins d’une culture',
    description: 'Les conseils sont recalculés pour la culture demandée.',
  })
  @ApiOkResponse({ type: SoilAnalysesDto })
  async findAll(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Query() { crop }: SoilQueryDto,
  ): Promise<SoilAnalysesDto> {
    return toDto(await this.soil.findAll(farmId, parcelId, crop));
  }

  @Roles('MANAGER')
  @Post()
  @ApiOperation({ summary: 'Enregistre les résultats d’un laboratoire' })
  @ApiCreatedResponse({ type: SoilAnalysesDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou SOIL_ANALYSIS_EXISTS',
  })
  async add(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Body() dto: SaveSoilAnalysisDto,
  ): Promise<SoilAnalysesDto> {
    return toDto(await this.soil.add(farmId, parcelId, dto));
  }

  @Roles('MANAGER')
  @Put(':id')
  @ApiOperation({ summary: 'Corrige une analyse' })
  @ApiOkResponse({ type: SoilAnalysesDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou SOIL_ANALYSIS_EXISTS',
  })
  async update(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveSoilAnalysisDto,
  ): Promise<SoilAnalysesDto> {
    return toDto(await this.soil.update(farmId, parcelId, id, dto));
  }

  @Roles('MANAGER')
  @Delete(':id')
  @ApiOperation({ summary: 'Retire une analyse saisie par erreur' })
  @ApiOkResponse({ type: SoilAnalysesDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  async remove(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SoilAnalysesDto> {
    return toDto(await this.soil.remove(farmId, parcelId, id));
  }
}

const toDto = ({ parcel, crop, analyses }: ParcelSoil): SoilAnalysesDto => ({
  crop: crop?.code ?? null,
  analyses: analyses.map((analysis) =>
    SoilAnalysisDto.from(analysis, crop, parcel),
  ),
});
