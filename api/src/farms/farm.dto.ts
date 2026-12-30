import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsString, Length, MaxLength, ValidateIf } from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import {
  type Farm,
  FarmType,
  type User,
  UserRole,
} from '../generated/prisma/client.js';
import { REGIONS } from './regions.js';

export class CreateFarmDto {
  @ApiProperty({ example: 'Domaine Idrissi' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 80)
  name: string;

  @ApiProperty({ enum: REGIONS, example: 'SOUSS_MASSA' })
  @IsIn(REGIONS)
  region: string;

  @ApiProperty({ enum: FarmType, enumName: 'FarmType' })
  @IsIn(Object.values(FarmType))
  type: FarmType;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Oliviers et agrumes, en famille depuis 1987',
  })
  @NormalizeSpaces()
  @ValidateIf((farm: CreateFarmDto) => farm.description != null)
  @IsString()
  @MaxLength(200)
  description?: string | null;
}

export class UpdateFarmDto extends PartialType(CreateFarmDto, {
  // A null name is refused, an absent one is left unchanged.
  skipNullProperties: false,
}) {}

export class FarmDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Domaine Idrissi' })
  name: string;

  @ApiProperty({ enum: REGIONS })
  region: string;

  @ApiProperty({ enum: FarmType, enumName: 'FarmType' })
  type: FarmType;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  createdAt: Date;

  static from(farm: Farm): FarmDto {
    const { id, name, region, type, description, createdAt } = farm;
    return { id, name, region, type, description, createdAt };
  }
}

export class MemberDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Youssef Amrani' })
  fullName: string;

  @ApiProperty({ example: 'youssef@exemple.ma' })
  email: string;

  @ApiProperty({ enum: UserRole, enumName: 'UserRole' })
  role: UserRole;

  static from(user: User): MemberDto {
    const { id, fullName, email, role } = user;
    return { id, fullName, email, role };
  }
}
