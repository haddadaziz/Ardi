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
import { VerifiedUser } from '../auth/decorators/verified-user.decorator.js';
import { ErrorResponseDto } from '../common/errors/error-response.dto.js';
import type { User } from '../generated/prisma/client.js';
import {
  CreateInvitationDto,
  InvitationDto,
  ReceivedInvitationDto,
} from './invitation.dto.js';
import { InvitationsService } from './invitations.service.js';

@ApiTags('Invitations')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Roles('MANAGER')
  @Post()
  @ApiOperation({
    summary: 'Invite un technicien par son adresse e-mail',
    description:
      'Aucun e-mail n’est envoyé : la personne voit l’invitation en se connectant avec cette adresse. Elle peut y répondre pendant 14 jours.',
  })
  @ApiCreatedResponse({ type: InvitationDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ALREADY_INVITED, ALREADY_MEMBER ou INVITEE_UNAVAILABLE',
  })
  async create(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Body() { email }: CreateInvitationDto,
  ): Promise<InvitationDto> {
    return InvitationDto.from(
      await this.invitations.create(farmId, user.id, email),
    );
  }

  @Roles('MANAGER')
  @Get()
  @ApiOperation({
    summary: 'Invitations envoyées par l’exploitation, la dernière en premier',
  })
  @ApiOkResponse({ type: [InvitationDto] })
  async findSent(@FarmId() farmId: string): Promise<InvitationDto[]> {
    const invitations = await this.invitations.findSent(farmId);
    return invitations.map((invitation) => InvitationDto.from(invitation));
  }

  @Roles('MANAGER')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Annule une invitation en attente' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  cancel(
    @FarmId() farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.invitations.cancel(farmId, id);
  }

  @Roles('TECHNICIAN')
  @Get('received')
  @ApiOperation({
    summary: 'Invitations en attente de réponse du technicien connecté',
  })
  @ApiOkResponse({ type: [ReceivedInvitationDto] })
  async findReceived(
    @VerifiedUser() { email }: User,
  ): Promise<ReceivedInvitationDto[]> {
    const invitations = await this.invitations.findReceived(email);
    return invitations.map((invitation) =>
      ReceivedInvitationDto.from(invitation),
    );
  }

  @Roles('TECHNICIAN')
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Adresse e-mail à confirmer d’abord (EMAIL_NOT_VERIFIED)',
  })
  @Post(':id/accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Rejoint l’exploitation et refuse les autres invitations',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Le technicien a déjà une exploitation (ALREADY_IN_A_FARM)',
  })
  accept(
    @VerifiedUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.invitations.accept(user, id);
  }

  @Roles('TECHNICIAN')
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Adresse e-mail à confirmer d’abord (EMAIL_NOT_VERIFIED)',
  })
  @Post(':id/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Refuse une invitation' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  reject(
    @VerifiedUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.invitations.reject(user, id);
  }
}
