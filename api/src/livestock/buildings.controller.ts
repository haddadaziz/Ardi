import {
  Body,
  Controller,
  Delete,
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
  ApiNoContentResponse,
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
  BuildingDto,
  CreateBuildingDto,
  UpdateBuildingDto,
} from './building.dto.js';
import { BuildingsService } from './buildings.service.js';

@ApiTags('Élevage : bâtiments')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('buildings')
export class BuildingsController {
  constructor(private readonly buildings: BuildingsService) {}

  @Get()
  @ApiOperation({ summary: 'Bâtiments d’élevage, avec leur effectif' })
  @ApiOkResponse({ type: [BuildingDto] })
  async findAll(@FarmId() farmId: string): Promise<BuildingDto[]> {
    const buildings = await this.buildings.findAll(farmId);
    return buildings.map((building) => BuildingDto.from(building));
  }

  @Roles('MANAGER')
  @Post()
  @ApiOperation({ summary: 'Place un bâtiment sur la carte' })
  @ApiCreatedResponse({ type: BuildingDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async create(
    @FarmId() farmId: string,
    @Body() dto: CreateBuildingDto,
  ): Promise<BuildingDto> {
    return BuildingDto.from(await this.buildings.create(farmId, dto));
  }

  @Roles('MANAGER')
  @Patch(':id')
  @ApiOperation({ summary: 'Corrige ou déplace un bâtiment' })
  @ApiOkResponse({ type: BuildingDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async update(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBuildingDto,
  ): Promise<BuildingDto> {
    return BuildingDto.from(await this.buildings.update(farmId, id, dto));
  }

  @Roles('MANAGER')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retire un bâtiment sans animaux' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'BUILDING_IN_USE',
  })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.buildings.remove(farmId, id);
  }
}
