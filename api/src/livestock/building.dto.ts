import { ApiProperty, PartialType } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { type Building, BuildingType } from '../generated/prisma/client.js';

export class CreateBuildingDto {
  @ApiProperty({ example: 'Étable du puits' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 60)
  name: string;

  @ApiProperty({ enum: BuildingType, enumName: 'BuildingType' })
  @IsEnum(BuildingType)
  type: BuildingType;

  @ApiProperty({ example: -9.2351 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({ example: 32.3009 })
  @IsNumber()
  @Min(-85)
  @Max(85)
  latitude: number;

  @ApiProperty({ example: 30, description: 'Nombre d’animaux au maximum' })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  capacity: number;
}

export class UpdateBuildingDto extends PartialType(CreateBuildingDto, {
  // A null value is refused, an absent one is left unchanged.
  skipNullProperties: false,
}) {}

export type BuildingWithHeadcount = Building & { headcount: number };

export class BuildingDto extends CreateBuildingDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    example: 24,
    description: 'Animaux de ses troupeaux. Peut dépasser la capacité',
  })
  headcount: number;

  static from(building: BuildingWithHeadcount): BuildingDto {
    const { id, name, type, longitude, latitude, capacity, headcount } =
      building;
    return { id, name, type, longitude, latitude, capacity, headcount };
  }
}
