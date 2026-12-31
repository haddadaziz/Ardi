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
  AnimalLotDto,
  AnimalLotsQueryDto,
  SaveAnimalLotDto,
} from './animal-lot.dto.js';
import { AnimalLotsService } from './animal-lots.service.js';

/** What the farm earns is for its manager. */
const seesPrices = ({ role }: User) => role === 'MANAGER';

@ApiTags('Lots d’œufs et de lait')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller()
export class AnimalLotsController {
  constructor(private readonly lots: AnimalLotsService) {}

  @Get('animal-lots')
  @ApiOperation({
    summary: 'Lots d’œufs et de lait, du plus récent au plus ancien',
    description: 'Tous ceux de l’exploitation, ou ceux d’un troupeau.',
  })
  @ApiOkResponse({ type: [AnimalLotDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async findAll(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Query() query: AnimalLotsQueryDto,
  ): Promise<AnimalLotDto[]> {
    const lots = await this.lots.findAll(farmId, query);
    return lots.map((lot) => AnimalLotDto.from(lot, seesPrices(user)));
  }

  @Get('animal-lots/:id')
  @ApiOperation({ summary: 'Un lot d’œufs ou de lait' })
  @ApiOkResponse({ type: AnimalLotDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AnimalLotDto> {
    const lot = await this.lots.find(farmId, id);
    return AnimalLotDto.from(lot, seesPrices(user));
  }

  @Post('herds/:herdId/lots')
  @ApiOperation({
    summary: 'Déclare un lot d’œufs ou de lait',
    description:
      'Refusé pendant le délai d’attente d’un soin. Dans un troupeau suivi animal par animal, le lait des animaux non traités reste vendable, à hauteur de ce qui est noté.',
  })
  @ApiCreatedResponse({ type: AnimalLotDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'WITHDRAWAL_ACTIVE, MILK_WITHHELD ou NO_ANIMAL_ON_DAY',
  })
  async create(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: SaveAnimalLotDto,
  ): Promise<AnimalLotDto> {
    const lot = await this.lots.create(user, farmId, herdId, dto);
    return AnimalLotDto.from(lot, seesPrices(user));
  }

  @Put('animal-lots/:id')
  @ApiOperation({
    summary: 'Corrige un lot d’œufs ou de lait',
    description: 'Mêmes contrôles qu’à la déclaration.',
  })
  @ApiOkResponse({ type: AnimalLotDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'WITHDRAWAL_ACTIVE, MILK_WITHHELD ou NO_ANIMAL_ON_DAY',
  })
  async update(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveAnimalLotDto,
  ): Promise<AnimalLotDto> {
    const lot = await this.lots.update(user, farmId, id, dto);
    return AnimalLotDto.from(lot, seesPrices(user));
  }

  @Roles('MANAGER')
  @Delete('animal-lots/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprime un lot déclaré par erreur' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.lots.remove(farmId, id);
  }
}
