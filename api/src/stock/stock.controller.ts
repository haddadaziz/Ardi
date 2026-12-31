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
  CreateStockItemDto,
  JournalDto,
  JournalMovementDto,
  JournalQueryDto,
  RecordManureDto,
  RecordStockMovementDto,
  StockItemDetailDto,
  StockItemDto,
  UpdateStockItemDto,
} from './stock.dto.js';
import { StockService } from './stock.service.js';

/** What the farm paid is for its manager. */
const seesCosts = ({ role }: User) => role === 'MANAGER';

@ApiTags('Stocks')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get('items')
  @ApiOperation({ summary: 'Articles en stock, archivés compris' })
  @ApiOkResponse({ type: [StockItemDto] })
  async findAll(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
  ): Promise<StockItemDto[]> {
    const items = await this.stock.findAll(farmId);
    return items.map((item) => StockItemDto.from(item, seesCosts(user)));
  }

  @Get('items/:id')
  @ApiOperation({ summary: 'Un article et son journal' })
  @ApiOkResponse({ type: StockItemDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async find(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.find(farmId, id),
      seesCosts(user),
    );
  }

  @Get('movements')
  @ApiOperation({
    summary: 'Journal de tous les articles, 50 mouvements à la fois',
  })
  @ApiOkResponse({ type: JournalDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async readJournal(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Query() { before }: JournalQueryDto,
  ): Promise<JournalDto> {
    const { movements, next } = await this.stock.readJournal(farmId, before);
    return {
      movements: movements.map((movement) =>
        JournalMovementDto.fromJournal(movement, seesCosts(user)),
      ),
      next,
    };
  }

  @Roles('MANAGER')
  @Post('items')
  @ApiOperation({ summary: 'Ajoute un article, avec ce qui est déjà en stock' })
  @ApiCreatedResponse({ type: StockItemDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ITEM_NAME_TAKEN',
  })
  async create(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Body() dto: CreateStockItemDto,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.create(user, farmId, dto),
      true,
    );
  }

  @Roles('MANAGER')
  @Patch('items/:id')
  @ApiOperation({ summary: 'Corrige un article ou son seuil d’alerte' })
  @ApiOkResponse({ type: StockItemDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ITEM_NAME_TAKEN ou ITEM_ARCHIVED',
  })
  async update(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStockItemDto,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.update(farmId, id, dto),
      true,
    );
  }

  @Roles('MANAGER')
  @Post('items/:id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive un article, avec son journal' })
  @ApiOkResponse({ type: StockItemDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async archive(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.setArchived(farmId, id, true),
      true,
    );
  }

  @Roles('MANAGER')
  @Post('items/:id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remet un article archivé dans les stocks' })
  @ApiOkResponse({ type: StockItemDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async restore(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.setArchived(farmId, id, false),
      true,
    );
  }

  @Roles('MANAGER')
  @Delete('items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprime un article dont rien n’est sorti' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'ITEM_IN_USE' })
  remove(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.stock.remove(farmId, id);
  }

  @Post('items/:id/movements')
  @ApiOperation({
    summary: 'Enregistre un achat, une sortie ou un inventaire',
    description:
      'Un technicien ne déclare que les utilisations et les pertes. Un achat change le prix moyen du stock.',
  })
  @ApiCreatedResponse({ type: StockItemDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'NOT_ENOUGH_STOCK ou ITEM_ARCHIVED',
  })
  async record(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordStockMovementDto,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.record(user, farmId, id, dto),
      seesCosts(user),
    );
  }

  @Roles('MANAGER')
  @Delete('items/:id/movements/:movementId')
  @ApiOperation({ summary: 'Annule le dernier mouvement d’un article' })
  @ApiOkResponse({ type: StockItemDetailDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'STOCK_MOVEMENT_LOCKED ou ITEM_ARCHIVED',
  })
  async undo(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('movementId', ParseUUIDPipe) movementId: string,
  ): Promise<StockItemDetailDto> {
    return StockItemDetailDto.fromDetail(
      await this.stock.undo(farmId, id, movementId),
      true,
    );
  }
}

@ApiTags('Stocks')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@Controller('herds/:herdId/manure')
export class ManureController {
  constructor(private readonly stock: StockService) {}

  @Post()
  @ApiOperation({
    summary: 'Met le fumier d’un troupeau en stock',
    description:
      'Dans un article de la catégorie Engrais. Il est ensuite épandu par une intervention de fertilisation, comme les autres engrais.',
  })
  @ApiCreatedResponse({ type: StockItemDetailDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ITEM_NAME_TAKEN, ITEM_ARCHIVED ou ITEM_NOT_SUITABLE',
  })
  async collect(
    @CurrentUser() user: User,
    @FarmId() farmId: string,
    @Param('herdId', ParseUUIDPipe) herdId: string,
    @Body() dto: RecordManureDto,
  ): Promise<StockItemDetailDto> {
    const detail = await this.stock.collectManure(user, farmId, herdId, dto);
    return StockItemDetailDto.fromDetail(detail, seesCosts(user));
  }
}
