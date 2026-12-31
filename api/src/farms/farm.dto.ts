import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsString, Length, MaxLength, ValidateIf } from 'class-validator';
import { IsPolygon, POLYGON_EXAMPLE } from '../common/geo/is-polygon.js';
import type { Polygon } from '../common/geo/polygon.js';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { OptionalText } from '../common/validation/optional-text.js';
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

  /** Its format depends on the service that gave it. */
  @OptionalText(40)
  nationalId?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Contour GeoJSON du domaine, avec les règles des parcelles',
    example: POLYGON_EXAMPLE,
  })
  @ValidateIf((farm: CreateFarmDto) => farm.outline !== undefined)
  @IsPolygon()
  outline?: Polygon;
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

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Numéro national de l’exploitation',
  })
  nationalId: string | null;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'Vide tant que le gérant n’a pas délimité son domaine',
    example: POLYGON_EXAMPLE,
  })
  outline: Polygon | null;

  @ApiProperty({ type: Number, nullable: true, example: 24.5 })
  areaHectares: number | null;

  @ApiProperty()
  createdAt: Date;

  static from(farm: Farm): FarmDto {
    const { id, name, region, type, description, areaHectares, createdAt } =
      farm;
    return {
      id,
      name,
      region,
      type,
      description,
      nationalId: farm.nationalId,
      // Checked by parsePolygon before it was stored.
      outline: farm.outlineGeoJson as unknown as Polygon | null,
      areaHectares,
      createdAt,
    };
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
