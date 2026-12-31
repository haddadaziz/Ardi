import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { REGIONS } from '../farms/regions.js';
import {
  type Farm,
  FarmType,
  type User,
  UserRole,
} from '../generated/prisma/client.js';

/** Its fields, to build a larger answer from it. */
type Fields<T> = Omit<T, never>;

class PageQueryDto {
  @ApiPropertyOptional({ description: 'Partie d’un nom ou d’un e-mail' })
  @IsOptional()
  @NormalizeSpaces()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    default: 1,
    minimum: 1,
    description: 'Numéro de la page',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;
}

export class FarmQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    enum: REGIONS,
    description: 'Seulement celles de cette région',
  })
  @IsOptional()
  @IsIn(REGIONS)
  region?: string;
}

export class AccountQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    enum: UserRole,
    enumName: 'UserRole',
    description: 'Seulement ceux de ce rôle',
  })
  @IsOptional()
  @IsIn(Object.values(UserRole))
  role?: UserRole;
}

export class OverviewDto {
  @ApiProperty()
  farms: number;

  @ApiProperty({ description: 'Une personne au moins est venue en 30 jours' })
  activeFarms: number;

  @ApiProperty({ description: 'Créées en 30 jours' })
  newFarms: number;

  @ApiProperty({ description: 'Somme des parcelles non archivées' })
  parcelHectares: number;

  @ApiProperty()
  managers: number;

  @ApiProperty()
  technicians: number;

  @ApiProperty({ description: 'Comptes à l’adresse e-mail non confirmée' })
  unverifiedAccounts: number;

  @ApiProperty({ description: 'Gérants et techniciens sans exploitation' })
  accountsWithoutFarm: number;
}

/** An account as an administrator sees it: never the password hash. */
export class SupervisedAccountDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Salma Idrissi' })
  fullName: string;

  @ApiProperty({ example: 'salma@exemple.ma' })
  email: string;

  @ApiProperty({ enum: UserRole, enumName: 'UserRole' })
  role: UserRole;

  @ApiProperty()
  isEmailVerified: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ type: Date, nullable: true, description: 'À 15 min près' })
  lastSeenAt: Date | null;

  static from(user: User): Fields<SupervisedAccountDto> {
    const { id, fullName, email, role, createdAt, lastSeenAt } = user;
    const isEmailVerified = user.emailVerifiedAt !== null;
    return {
      id,
      fullName,
      email,
      role,
      isEmailVerified,
      createdAt,
      lastSeenAt,
    };
  }
}

export class FarmReferenceDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Domaine Idrissi' })
  name: string;
}

export class ListedAccountDto extends SupervisedAccountDto {
  @ApiProperty({ type: FarmReferenceDto, nullable: true })
  farm: FarmReferenceDto | null;
}

export class SupervisedFarmDto extends FarmReferenceDto {
  @ApiProperty({ enum: REGIONS })
  region: string;

  @ApiProperty({ enum: FarmType, enumName: 'FarmType' })
  type: FarmType;

  @ApiProperty({ example: 'Salma Idrissi' })
  managerName: string;

  @ApiProperty()
  members: number;

  @ApiProperty({ description: 'Sans les parcelles archivées' })
  parcels: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Dernière visite d’une personne de l’équipe',
  })
  lastSeenAt: Date | null;

  static from(
    farm: Farm & {
      owner: { fullName: string };
      members: Pick<User, 'lastSeenAt'>[];
      _count: { parcels: number };
    },
  ): Fields<SupervisedFarmDto> {
    const { id, name, region, type, createdAt, members } = farm;
    const visits = members.map(({ lastSeenAt }) => lastSeenAt?.getTime() ?? 0);
    const lastVisit = Math.max(0, ...visits);
    return {
      id,
      name,
      region,
      type,
      managerName: farm.owner.fullName,
      members: members.length,
      parcels: farm._count.parcels,
      createdAt,
      lastSeenAt: lastVisit ? new Date(lastVisit) : null,
    };
  }
}

/** Only counts: what a farm grows, sells and earns stays inside the farm. */
export class FarmUsageDto {
  @ApiProperty()
  buildings: number;

  @ApiProperty()
  herds: number;

  @ApiProperty()
  tasks: number;

  @ApiProperty({ description: 'Lots de récolte, d’œufs et de lait' })
  lots: number;

  @ApiProperty()
  pendingInvitations: number;
}

export class SupervisedFarmDetailDto extends SupervisedFarmDto {
  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty({ description: 'Somme des parcelles non archivées' })
  parcelHectares: number;

  @ApiProperty({ type: FarmUsageDto })
  usage: FarmUsageDto;

  @ApiProperty({ type: [SupervisedAccountDto] })
  team: SupervisedAccountDto[];
}

class PageDto {
  @ApiProperty({ description: 'Sur toutes les pages' })
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageCount: number;
}

export class FarmPageDto extends PageDto {
  @ApiProperty({ type: [SupervisedFarmDto] })
  items: SupervisedFarmDto[];
}

export class AccountPageDto extends PageDto {
  @ApiProperty({ type: [ListedAccountDto] })
  items: ListedAccountDto[];
}
