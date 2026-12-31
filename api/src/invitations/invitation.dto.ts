import { ApiProperty, PickType } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';
import { NormalizeEmail } from '../common/validation/normalize.js';
import { FarmDto } from '../farms/farm.dto.js';
import {
  type Farm,
  type Invitation,
  InvitationStatus,
  type User,
} from '../generated/prisma/client.js';

export class CreateInvitationDto {
  @ApiProperty({ example: 'youssef@exemple.ma' })
  @NormalizeEmail()
  @IsEmail()
  email: string;
}

/** An invitation as the manager who sent it sees it. */
export class InvitationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'youssef@exemple.ma' })
  email: string;

  @ApiProperty({ enum: InvitationStatus, enumName: 'InvitationStatus' })
  status: InvitationStatus;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  expiresAt: Date;

  @ApiProperty({
    description: 'En attente, mais trop ancienne pour être acceptée',
  })
  isExpired: boolean;

  @ApiProperty({ type: Date, nullable: true })
  respondedAt: Date | null;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Départ du dernier e-mail, vide si aucun n’a pu partir',
  })
  mailedAt: Date | null;

  static from(invitation: Invitation): InvitationDto {
    const { id, email, status, createdAt, expiresAt } = invitation;
    const { respondedAt, mailedAt } = invitation;
    const isExpired = status === 'PENDING' && expiresAt <= new Date();
    return {
      id,
      email,
      status,
      createdAt,
      expiresAt,
      isExpired,
      respondedAt,
      mailedAt,
    };
  }
}

export class InvitingFarmDto extends PickType(FarmDto, [
  'name',
  'region',
  'type',
  'description',
]) {}

/** An invitation as the invited technician sees it. */
export class ReceivedInvitationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Salma Idrissi' })
  inviterName: string;

  @ApiProperty({ type: InvitingFarmDto })
  farm: InvitingFarmDto;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  expiresAt: Date;

  static from(
    invitation: Invitation & { farm: Farm; inviter: User },
  ): ReceivedInvitationDto {
    const { id, createdAt, expiresAt, inviter, farm } = invitation;
    const { name, region, type, description } = farm;
    return {
      id,
      createdAt,
      expiresAt,
      inviterName: inviter.fullName,
      farm: { name, region, type, description },
    };
  }
}
