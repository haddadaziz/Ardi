import {
  Body,
  Controller,
  Delete,
  Get,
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
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import {
  HerdHealthDetailDto,
  HerdHealthDto,
  SaveDiseaseDto,
} from './animal-health.dto.js';
import { AnimalHealthService } from './animal-health.service.js';
import { DiseasesService } from './diseases.service.js';

@ApiTags('Élevage : santé')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('animal-health')
export class AnimalHealthController {
  constructor(private readonly health: AnimalHealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Santé de chaque troupeau',
    description:
      'Délais d’attente en cours, mortalité anormale, maladies et prochain soin.',
  })
  @ApiOkResponse({ type: [HerdHealthDto] })
  async findAll(@FarmId() farmId: string): Promise<HerdHealthDto[]> {
    const herds = await this.health.findAll(farmId);
    return herds.map((herd) => HerdHealthDto.from(herd));
  }
}

@ApiTags('Élevage : santé')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@Controller('herds/:herdId')
export class HerdHealthController {
  constructor(
    private readonly health: AnimalHealthService,
    private readonly diseases: DiseasesService,
  ) {}

  @Get('health')
  @ApiOperation({
    summary: 'Santé d’un troupeau, avec ses maladies',
    description:
      'Ses soins se lisent avec `GET /api/tasks?herdId=…&isCare=true`.',
  })
  @ApiOkResponse({ type: HerdHealthDetailDto })
  async find(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
  ): Promise<HerdHealthDetailDto> {
    return HerdHealthDetailDto.fromDetail(
      await this.health.find(farmId, herdId),
    );
  }

  @Post('diseases')
  @ApiOperation({ summary: 'Signale une maladie' })
  @ApiCreatedResponse({ type: HerdHealthDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NO_ANIMAL_ON_DAY',
  })
  async add(
    @CurrentUser() { id: userId }: User,
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: SaveDiseaseDto,
  ): Promise<HerdHealthDetailDto> {
    return HerdHealthDetailDto.fromDetail(
      await this.diseases.add(userId, farmId, herdId, dto),
    );
  }

  @Put('diseases/:id')
  @ApiOperation({ summary: 'Corrige une maladie, ou la termine' })
  @ApiOkResponse({ type: HerdHealthDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async update(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDiseaseDto,
  ): Promise<HerdHealthDetailDto> {
    return HerdHealthDetailDto.fromDetail(
      await this.diseases.update(farmId, herdId, id, dto),
    );
  }

  @Roles('MANAGER')
  @Delete('diseases/:id')
  @ApiOperation({ summary: 'Retire une maladie signalée par erreur' })
  @ApiOkResponse({ type: HerdHealthDetailDto })
  async remove(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdHealthDetailDto> {
    return HerdHealthDetailDto.fromDetail(
      await this.diseases.remove(farmId, herdId, id),
    );
  }
}
