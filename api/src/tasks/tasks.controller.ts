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
  CompleteTaskDto,
  LaborPriceDto,
  RecordTaskDto,
  SaveTaskDto,
  TaskDto,
  TasksQueryDto,
} from './task.dto.js';
import { TasksService } from './tasks.service.js';

/** What the farm paid is for its manager. */
const seesCosts = ({ role }: User) => role === 'MANAGER';

@ApiTags('Interventions')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @ApiOperation({
    summary: 'Interventions à faire, ou celles d’un mois',
    description:
      'Sans filtre, celles à faire et en cours. Avec un mois, une parcelle ou un troupeau, les autres aussi.',
  })
  @ApiOkResponse({ type: [TaskDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async findAll(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Query() query: TasksQueryDto,
  ): Promise<TaskDto[]> {
    const tasks = await this.tasks.findAll(farmId, query);
    return tasks.map((task) => TaskDto.from(task, seesCosts(user)));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Une intervention' })
  @ApiOkResponse({ type: TaskDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskDto> {
    return TaskDto.from(await this.tasks.find(farmId, id), seesCosts(user));
  }

  @Post()
  @ApiOperation({ summary: 'Planifie une intervention' })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED ou ITEM_ARCHIVED',
  })
  async create(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Body() dto: SaveTaskDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.create(user, farmId, dto),
      seesCosts(user),
    );
  }

  @Post('done')
  @ApiOperation({
    summary: 'Enregistre une intervention déjà faite, sans la planifier',
  })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'NOT_ENOUGH_STOCK, DAR_ACTIVE, NO_ANIMAL_ON_DAY, PARCEL_ARCHIVED ou ITEM_ARCHIVED',
  })
  async record(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Body() dto: RecordTaskDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.record(user, farmId, dto),
      seesCosts(user),
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Corrige une intervention qui n’est pas terminée' })
  @ApiOkResponse({ type: TaskDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'TASK_CLOSED, PARCEL_ARCHIVED ou ITEM_ARCHIVED',
  })
  async update(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveTaskDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.update(user, farmId, id, dto),
      seesCosts(user),
    );
  }

  @Roles('MANAGER')
  @Patch(':id/labor-price')
  @ApiOperation({
    summary: 'Écrit ou corrige le prix de la main-d’œuvre',
    description:
      'Possible aussi une fois l’intervention terminée. Un technicien note les heures sans leur prix.',
  })
  @ApiOkResponse({ type: TaskDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'NO_LABOR' })
  async priceLabor(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { unitCost }: LaborPriceDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.priceLabor(farmId, id, unitCost),
      true,
    );
  }

  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Commence une intervention' })
  @ApiOkResponse({ type: TaskDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'TASK_CLOSED' })
  async start(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskDto> {
    return TaskDto.from(await this.tasks.start(farmId, id), seesCosts(user));
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Termine une intervention et diminue le stock',
    description:
      'Les quantités réelles remplacent celles prévues. Le stock et l’intervention changent dans une seule transaction.',
  })
  @ApiOkResponse({ type: TaskDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description:
      'NOT_ENOUGH_STOCK, TASK_CLOSED, DAR_ACTIVE, NO_ANIMAL_ON_DAY, PARCEL_ARCHIVED ou ITEM_ARCHIVED',
  })
  async complete(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteTaskDto,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.complete(user, farmId, id, dto),
      seesCosts(user),
    );
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Annule une intervention' })
  @ApiOkResponse({ type: TaskDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'TASK_CLOSED' })
  async cancel(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskDto> {
    return TaskDto.from(await this.tasks.cancel(farmId, id), seesCosts(user));
  }

  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rouvre une intervention annulée, ou terminée par erreur',
    description:
      'Seul le gérant rouvre une intervention terminée : ses intrants reviennent en stock.',
  })
  @ApiOkResponse({ type: TaskDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'TASK_OPEN' })
  async reopen(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TaskDto> {
    return TaskDto.from(
      await this.tasks.reopen(user, farmId, id),
      seesCosts(user),
    );
  }

  @Roles('MANAGER')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprime une intervention créée par erreur' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'TASK_IN_USE' })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.tasks.remove(farmId, id);
  }
}
