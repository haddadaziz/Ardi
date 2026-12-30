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
import { IssueDto, SaveIssueDto } from './issue.dto.js';
import { IssuesService } from './issues.service.js';

@ApiTags('Maladies et ravageurs')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@ApiNotFoundResponse({ type: ErrorResponseDto })
@Controller('parcels/:parcelId/issues')
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Get()
  @ApiOperation({ summary: 'Maladies et ravageurs signalés sur une parcelle' })
  @ApiOkResponse({ type: [IssueDto] })
  async findAll(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
  ): Promise<IssueDto[]> {
    const issues = await this.issues.findAll(farmId, parcelId);
    return issues.map((issue) => IssueDto.from(issue));
  }

  @Post()
  @ApiOperation({ summary: 'Signale une maladie ou un ravageur' })
  @ApiCreatedResponse({ type: [IssueDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  async add(
    @CurrentUser() { id: userId }: User,
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Body() dto: SaveIssueDto,
  ): Promise<IssueDto[]> {
    const issues = await this.issues.add(userId, farmId, parcelId, dto);
    return issues.map((issue) => IssueDto.from(issue));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Corrige un signalement, ou le termine' })
  @ApiOkResponse({ type: [IssueDto] })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  async update(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveIssueDto,
  ): Promise<IssueDto[]> {
    const issues = await this.issues.update(farmId, parcelId, id, dto);
    return issues.map((issue) => IssueDto.from(issue));
  }

  @Roles('MANAGER')
  @Delete(':id')
  @ApiOperation({ summary: 'Retire un signalement fait par erreur' })
  @ApiOkResponse({ type: [IssueDto] })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'PARCEL_ARCHIVED',
  })
  async remove(
    @FarmId() farmId: string,
    @Param('parcelId', ParseUUIDPipe) parcelId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<IssueDto[]> {
    const issues = await this.issues.remove(farmId, parcelId, id);
    return issues.map((issue) => IssueDto.from(issue));
  }
}
