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
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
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
import { LimitInvitations } from './invitation-throttler.guard.js';
import { InvitationsService } from './invitations.service.js';

const TooManyInvitations = () =>
  ApiTooManyRequestsResponse({
    type: ErrorResponseDto,
    description: 'Plus de 20 en une heure (TOO_MANY_INVITATIONS)',
  });

@ApiTags('Invitations')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Roles('MANAGER')
  @LimitInvitations()
  @Post()
  @ApiOperation({
    summary: 'Invite un technicien par son adresse e-mail',
    description:
      'La personne reçoit un e-mail, si le gérant a confirmé sa propre adresse. Elle voit aussi l’invitation en se connectant avec cette adresse, et peut y répondre pendant 14 jours.',
  })
  @ApiCreatedResponse({ type: InvitationDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'ALREADY_INVITED, ALREADY_MEMBER ou INVITEE_UNAVAILABLE',
  })
  @TooManyInvitations()
  async create(
    @FarmId() farmId: string,
    @CurrentUser() user: User,
    @Body() { email }: CreateInvitationDto,
  ): Promise<InvitationDto> {
    return InvitationDto.from(
      await this.invitations.create(farmId, user, email),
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
  @LimitInvitations()
  @Post(':id/send')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Envoie de nouveau l’e-mail d’une invitation en attente',
    description: 'Un e-mail toutes les dix minutes au plus.',
  })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({
    type: ErrorResponseDto,
    description: 'Le gérant confirme d’abord son adresse (EMAIL_NOT_VERIFIED)',
  })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @TooManyInvitations()
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'L’e-mail n’a pas pu partir (MAIL_UNAVAILABLE)',
  })
  send(
    @FarmId() farmId: string,
    @VerifiedUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.invitations.sendAgain(farmId, user, id);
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
