import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreateParcelDto,
  CropDto,
  ParcelDto,
  UpdateParcelDto,
} from './parcel.dto.js';
import { ParcelsService } from './parcels.service.js';

@ApiTags('Parcelles')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({
  type: ErrorResponseDto,
  description: 'Pas encore d’exploitation (NO_FARM)',
})
@Controller('parcels')
export class ParcelsController {
  constructor(private readonly parcels: ParcelsService) {}

  @Get()
  @ApiOperation({
    summary: 'Parcelles de l’exploitation, y compris les archivées',
  })
  @ApiOkResponse({ type: [ParcelDto] })
  async findAll(@FarmId() farmId: string): Promise<ParcelDto[]> {
    const parcels = await this.parcels.findAll(farmId);
    return parcels.map((parcel) => ParcelDto.from(parcel));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Fiche d’une parcelle' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.parcels.find(farmId, id));
  }

  @Roles('MANAGER')
  @Post()
  @ApiOperation({
    summary: 'Crée une parcelle à partir de son contour',
    description: 'La superficie est calculée, elle ne s’envoie pas.',
  })
  @ApiCreatedResponse({ type: ParcelDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async create(
    @FarmId() farmId: string,
    @Body() dto: CreateParcelDto,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.parcels.create(farmId, dto));
  }

  @Roles('MANAGER')
  @Patch(':id')
  @ApiOperation({ summary: 'Corrige la fiche ou le contour d’une parcelle' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou CROP_IN_USE',
  })
  async update(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateParcelDto,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.parcels.update(farmId, id, dto));
  }

  @Roles('MANAGER')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive une parcelle, en gardant son historique' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async archive(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.parcels.setArchived(farmId, id, true));
  }

  @Roles('MANAGER')
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remet une parcelle archivée sur la carte' })
  @ApiOkResponse({ type: ParcelDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async restore(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ParcelDto> {
    return ParcelDto.from(await this.parcels.setArchived(farmId, id, false));
  }
}

@ApiTags('Parcelles')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('crops')
export class CropsController {
  constructor(private readonly parcels: ParcelsService) {}

  @Get()
  @ApiOperation({ summary: 'Cultures connues d’Ardi' })
  @ApiOkResponse({ type: [CropDto] })
  async findAll(): Promise<CropDto[]> {
    const crops = await this.parcels.findCrops();
    return crops.map((crop) => CropDto.from(crop));
  }
}
