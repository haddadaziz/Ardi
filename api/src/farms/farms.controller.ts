import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
  CreateFarmDto,
  FarmDto,
  MemberDto,
  UpdateFarmDto,
} from './farm.dto.js';
import { FarmsService } from './farms.service.js';

/** No route takes the id of a farm: everyone only reaches their own. */
@ApiTags('Exploitations')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('farms')
export class FarmsController {
  constructor(private readonly farms: FarmsService) {}

  @Roles('MANAGER')
  @Post()
  @ApiOperation({ summary: 'Crée l’exploitation du gérant connecté' })
  @ApiCreatedResponse({ type: FarmDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Le gérant a déjà une exploitation (FARM_ALREADY_CREATED)',
  })
  async create(
    @CurrentUser() user: User,
    @Body() dto: CreateFarmDto,
  ): Promise<FarmDto> {
    return FarmDto.from(await this.farms.create(user.id, dto));
  }

  @Get('mine')
  @ApiOperation({ summary: 'Exploitation de la personne connectée' })
  @ApiOkResponse({ type: FarmDto })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Pas encore d’exploitation (NO_FARM)',
  })
  async findMine(@FarmId() farmId: string): Promise<FarmDto> {
    return FarmDto.from(await this.farms.find(farmId));
  }

  @Roles('MANAGER')
  @Patch('mine')
  @ApiOperation({ summary: 'Modifie l’exploitation du gérant connecté' })
  @ApiOkResponse({ type: FarmDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async updateMine(
    @FarmId() farmId: string,
    @Body() dto: UpdateFarmDto,
  ): Promise<FarmDto> {
    return FarmDto.from(await this.farms.update(farmId, dto));
  }

  @Get('mine/members')
  @ApiOperation({ summary: 'Équipe de l’exploitation, le gérant en premier' })
  @ApiOkResponse({ type: [MemberDto] })
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Pas encore d’exploitation (NO_FARM)',
  })
  async findMembers(@FarmId() farmId: string): Promise<MemberDto[]> {
    const members = await this.farms.findMembers(farmId);
    return members.map((member) => MemberDto.from(member));
  }
}
