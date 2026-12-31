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
  Put,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { FarmId } from '../auth/decorators/farm-id.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import { AnimalsService } from './animals.service.js';
import {
  AddAnimalDto,
  CreateHerdDto,
  EndGrazingDto,
  HerdDetailDto,
  HerdDto,
  RecordMovementDto,
  StartGrazingDto,
  UpdateAnimalDto,
  UpdateMovementDto,
  UpdateHerdDto,
} from './herd.dto.js';
import { HerdsService } from './herds.service.js';
import { MovementsService } from './movements.service.js';

/** What the animals were bought and sold for is for the manager. */
const seesPrices = ({ role }: User) => role === 'MANAGER';

@ApiTags('Élevage : troupeaux')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('herds')
export class HerdsController {
  constructor(private readonly herds: HerdsService) {}

  @Get()
  @ApiOperation({ summary: 'Troupeaux et bandes, avec leur effectif calculé' })
  @ApiOkResponse({ type: [HerdDto] })
  async findAll(@FarmId() farmId: string): Promise<HerdDto[]> {
    const herds = await this.herds.findAll(farmId);
    return herds.map((herd) => HerdDto.from(herd));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Animaux, mouvements et pâturages d’un troupeau' })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.herds.find(farmId, id),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Post()
  @ApiOperation({
    summary: 'Crée un troupeau, avec ses animaux s’il s’agit d’un lot',
  })
  @ApiCreatedResponse({ type: HerdDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async create(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateHerdDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.herds.create(farmId, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Patch(':id')
  @ApiOperation({ summary: 'Corrige un troupeau, ou le change de bâtiment' })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async update(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHerdDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.herds.update(farmId, id, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprime un troupeau créé par erreur' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'HERD_IN_USE, HERD_HAS_TASKS ou HERD_HAS_RECORDS',
  })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.herds.remove(farmId, id);
  }
}

/** What happens in a herd. Each answer gives the whole herd, with its new headcount. */
@ApiTags('Élevage : troupeaux')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@ApiBadRequestResponse({ type: ErrorResponseDto })
@Controller('herds/:herdId')
export class HerdLifeController {
  constructor(
    private readonly animals: AnimalsService,
    private readonly movements: MovementsService,
  ) {}

  @Roles('MANAGER', 'TECHNICIAN')
  @Post('animals')
  @ApiOperation({
    summary: 'Ajoute un animal, avec son arrivée',
    description: 'Un technicien n’enregistre que les naissances.',
  })
  @ApiCreatedResponse({ type: HerdDetailDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'TAG_TAKEN ou HERD_IS_BATCH',
  })
  async addAnimal(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: AddAnimalDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.animals.add(farmId, herdId, user.role, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Put('animals/:id')
  @ApiOperation({ summary: 'Corrige l’identité d’un animal' })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'TAG_TAKEN' })
  async updateAnimal(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnimalDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.animals.update(farmId, herdId, id, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Delete('animals/:id')
  @ApiOperation({ summary: 'Supprime un animal ajouté par erreur' })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ANIMAL_HAS_CARE ou ANIMAL_HAS_RECORDS',
  })
  async removeAnimal(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.animals.remove(farmId, herdId, id),
      seesPrices(user),
    );
  }

  @Get('animals/:id/photo')
  @ApiOperation({ summary: 'Photo d’un animal' })
  @ApiProduces('image/jpeg')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'ANIMAL_PHOTO_NOT_FOUND',
  })
  async findPhoto(
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(
      await this.animals.findPhoto(farmId, herdId, id),
      { type: 'image/jpeg' },
    );
  }

  @Roles('MANAGER', 'TECHNICIAN')
  @Put('animals/:id/photo')
  @ApiOperation({
    summary: 'Enregistre la photo d’un animal',
    description:
      'L’image JPEG elle-même, de 1 Mo au plus. Elle remplace celle d’avant.',
  })
  @ApiConsumes('image/jpeg')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiPayloadTooLargeResponse({ type: ErrorResponseDto })
  async savePhoto(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() photo: unknown,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.animals.savePhoto(farmId, herdId, id, photo),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Delete('animals/:id/photo')
  @ApiOperation({ summary: 'Supprime la photo d’un animal' })
  @ApiOkResponse({ type: HerdDetailDto })
  async removePhoto(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.animals.removePhoto(farmId, herdId, id),
      seesPrices(user),
    );
  }

  @Roles('MANAGER', 'TECHNICIAN')
  @Post('movements')
  @ApiOperation({
    summary: 'Enregistre une arrivée, un départ ou un transfert',
    description:
      'Une quantité pour un lot, une liste d’animaux sinon. Le prix est le total de tous les animaux. Un technicien n’enregistre que les naissances et les mortalités.',
  })
  @ApiCreatedResponse({ type: HerdDetailDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NOT_ENOUGH_ANIMALS, ANIMAL_GONE ou WITHDRAWAL_ACTIVE',
  })
  async recordMovement(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: RecordMovementDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.record(farmId, herdId, user.role, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Patch('movements/:id')
  @ApiOperation({
    summary:
      'Écrit ou corrige le prix d’un achat, d’une vente ou d’un abattage',
  })
  @ApiOkResponse({ type: HerdDetailDto })
  async priceMovement(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMovementDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.price(farmId, herdId, id, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Delete('movements/:id')
  @ApiOperation({ summary: 'Annule un mouvement saisi par erreur' })
  @ApiOkResponse({ type: HerdDetailDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NOT_ENOUGH_ANIMALS ou MOVEMENT_LOCKED',
  })
  async removeMovement(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.remove(farmId, herdId, id),
      seesPrices(user),
    );
  }

  @Roles('MANAGER', 'TECHNICIAN')
  @Post('grazings')
  @ApiOperation({ summary: 'Mène le troupeau sur une parcelle' })
  @ApiCreatedResponse({ type: HerdDetailDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  async startGrazing(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: StartGrazingDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.startGrazing(farmId, herdId, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER', 'TECHNICIAN')
  @Patch('grazings/:id')
  @ApiOperation({ summary: 'Termine le pâturage en cours' })
  @ApiOkResponse({ type: HerdDetailDto })
  async endGrazing(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EndGrazingDto,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.endGrazing(farmId, herdId, id, dto),
      seesPrices(user),
    );
  }

  @Roles('MANAGER')
  @Delete('grazings/:id')
  @ApiOperation({ summary: 'Retire un pâturage saisi par erreur' })
  @ApiOkResponse({ type: HerdDetailDto })
  async removeGrazing(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<HerdDetailDto> {
    return HerdDetailDto.fromDetail(
      await this.movements.removeGrazing(farmId, herdId, id),
      seesPrices(user),
    );
  }
}
