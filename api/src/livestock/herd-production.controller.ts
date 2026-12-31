import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  ParseUUIDPipe,
  type PipeTransform,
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
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import { invalidField } from '../common/errors/refusals.js';
import type { User } from '../generated/prisma/client.js';
import { isPastDay } from '../parcels/season.js';
import {
  AddBreedingDto,
  BreedingDto,
  type BreedingWithBirths,
  FailBreedingDto,
  RecordBirthDto,
} from './breeding.dto.js';
import { BreedingsService } from './breedings.service.js';
import { HerdFeedingDto, SaveRationDto } from './feeding.dto.js';
import { HerdProductionDto, SaveProductionDto } from './production.dto.js';
import { ProductionsService } from './productions.service.js';
import { RationsService } from './rations.service.js';
import { HerdGrowthDto, RecordWeighingDto } from './weighing.dto.js';
import { WeighingsService } from './weighings.service.js';

/** The day in the address of a production, such as 2026-12-28. */
@Injectable()
class PastDayPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (isPastDay(value)) return value;
    throw invalidField('date', 'isPastDay', 'date must be a day that has come');
  }
}

const toDtos = (breedings: BreedingWithBirths[]): BreedingDto[] =>
  breedings.map((breeding) => BreedingDto.from(breeding));

@ApiTags('Élevage : reproduction')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('breedings')
export class BreedingsController {
  constructor(private readonly breedings: BreedingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Mises bas attendues dans toute l’exploitation',
    description: 'De la plus proche à la plus lointaine.',
  })
  @ApiOkResponse({ type: [BreedingDto] })
  async findExpected(@FarmId() farmId: string): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.findExpected(farmId)).toSorted((a, b) =>
      a.expectedOn.localeCompare(b.expectedOn),
    );
  }
}

@ApiTags('Élevage : reproduction')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@Controller('herds/:herdId/breedings')
export class HerdBreedingsController {
  constructor(private readonly breedings: BreedingsService) {}

  @Get()
  @ApiOperation({ summary: 'Saillies et inséminations d’un troupeau' })
  @ApiOkResponse({ type: [BreedingDto] })
  async findAll(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.findAll(farmId, herdId));
  }

  @Post()
  @ApiOperation({
    summary: 'Enregistre une saillie ou une insémination',
    description:
      'Celle qui était en cours pour cette femelle est notée comme n’ayant pas pris.',
  })
  @ApiCreatedResponse({ type: [BreedingDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'HERD_LAYS_EGGS ou NO_ANIMAL_ON_DAY',
  })
  async add(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: AddBreedingDto,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.add(farmId, herdId, dto));
  }

  @Post(':id/births')
  @ApiOperation({
    summary: 'Enregistre une mise bas, et crée les petits',
    description:
      'Une ligne par petit, ou un nombre pour un lot. Un lot peut avoir plusieurs mises bas.',
  })
  @ApiCreatedResponse({ type: [BreedingDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'BREEDING_CLOSED, TAG_TAKEN ou NO_ANIMAL_ON_DAY',
  })
  async recordBirth(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordBirthDto,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.recordBirth(farmId, herdId, id, dto));
  }

  @Post(':id/failure')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Note qu’elle n’a pas pris, ou un avortement' })
  @ApiOkResponse({ type: [BreedingDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'BREEDING_CLOSED ou BREEDING_HAS_BIRTHS',
  })
  async fail(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FailBreedingDto,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.fail(farmId, herdId, id, dto));
  }

  @Roles('MANAGER')
  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Annule la fin d’une saillie, et retire les petits créés avec elle',
  })
  @ApiOkResponse({ type: [BreedingDto] })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'BREEDING_REPLACED, YOUNG_HAVE_RECORDS ou NOT_ENOUGH_ANIMALS',
  })
  async reopen(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.reopen(farmId, herdId, id));
  }

  @Roles('MANAGER')
  @Delete(':id')
  @ApiOperation({ summary: 'Retire une saillie notée par erreur' })
  @ApiOkResponse({ type: [BreedingDto] })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'BREEDING_HAS_BIRTHS',
  })
  async remove(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BreedingDto[]> {
    return toDtos(await this.breedings.remove(farmId, herdId, id));
  }
}

/** What a herd eats, and what it gives. */
@ApiTags('Élevage : alimentation et production')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@Controller('herds/:herdId')
export class HerdProductionController {
  constructor(
    private readonly rations: RationsService,
    private readonly productions: ProductionsService,
    private readonly weighings: WeighingsService,
  ) {}

  @Get('feeding')
  @ApiOperation({
    summary: 'Ration d’un troupeau et aliments distribués',
    description:
      'Une distribution est une intervention FEEDING : `POST /api/tasks/done`, avec `durationDays` si elle dure plusieurs jours.',
  })
  @ApiOkResponse({ type: HerdFeedingDto })
  async findFeeding(
    @FarmId() farmId: string,
    @CurrentUser() { role }: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
  ): Promise<HerdFeedingDto> {
    return HerdFeedingDto.from(
      await this.rations.find(farmId, herdId),
      role === 'MANAGER',
    );
  }

  @Roles('MANAGER')
  @Put('ration')
  @ApiOperation({ summary: 'Définit la ration d’un troupeau, par jour' })
  @ApiOkResponse({ type: HerdFeedingDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async saveRation(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: SaveRationDto,
  ): Promise<HerdFeedingDto> {
    return HerdFeedingDto.from(
      await this.rations.save(farmId, herdId, dto),
      true,
    );
  }

  @Get('productions')
  @ApiOperation({ summary: 'Lait ou œufs d’un troupeau, jour par jour' })
  @ApiOkResponse({ type: HerdProductionDto })
  async findProductions(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
  ): Promise<HerdProductionDto> {
    return HerdProductionDto.from(await this.productions.find(farmId, herdId));
  }

  @Put('productions/:date')
  @ApiOperation({
    summary: 'Note le lait ou les œufs d’un jour',
    description: 'Remplace ce qui était noté ce jour-là.',
  })
  @ApiParam({ name: 'date', example: '2026-12-28' })
  @ApiOkResponse({ type: HerdProductionDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NO_ANIMAL_ON_DAY ou MILK_IN_OTHER_HERD',
  })
  async saveProduction(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('date', PastDayPipe) date: string,
    @Body() dto: SaveProductionDto,
  ): Promise<HerdProductionDto> {
    return HerdProductionDto.from(
      await this.productions.save(farmId, herdId, date, dto),
    );
  }

  @Roles('MANAGER')
  @Delete('productions/:date')
  @ApiOperation({ summary: 'Retire un jour noté par erreur' })
  @ApiParam({ name: 'date', example: '2026-12-28' })
  @ApiOkResponse({ type: HerdProductionDto })
  async removeProduction(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('date', PastDayPipe) date: string,
  ): Promise<HerdProductionDto> {
    return HerdProductionDto.from(
      await this.productions.remove(farmId, herdId, date),
    );
  }

  @Get('weighings')
  @ApiOperation({
    summary: 'Pesées, gain de poids par jour et indice de consommation',
  })
  @ApiOkResponse({ type: HerdGrowthDto })
  async findWeighings(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
  ): Promise<HerdGrowthDto> {
    return HerdGrowthDto.from(await this.weighings.find(farmId, herdId));
  }

  @Post('weighings')
  @ApiOperation({
    summary: 'Enregistre une pesée',
    description:
      'Un poids par animal, ou un poids moyen pour un lot. Une seconde pesée le même jour corrige la première.',
  })
  @ApiCreatedResponse({ type: HerdGrowthDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NO_ANIMAL_ON_DAY',
  })
  async recordWeighing(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: RecordWeighingDto,
  ): Promise<HerdGrowthDto> {
    return HerdGrowthDto.from(await this.weighings.record(farmId, herdId, dto));
  }

  @Roles('MANAGER')
  @Delete('weighings/:id')
  @ApiOperation({ summary: 'Retire une pesée notée par erreur' })
  @ApiOkResponse({ type: HerdGrowthDto })
  async removeWeighing(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdGrowthDto> {
    return HerdGrowthDto.from(await this.weighings.remove(farmId, herdId, id));
  }
}
