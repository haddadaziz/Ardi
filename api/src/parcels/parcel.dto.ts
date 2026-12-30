import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  PartialType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNotEmptyObject,
  IsString,
  Length,
  Matches,
  registerDecorator,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import {
  type Crop,
  type CropRotation,
  IrrigationType,
  type Parcel,
} from '../generated/prisma/client.js';
import { isSowingDate, toDay } from './season.js';
import { parsePolygon, type Polygon } from './polygon.js';
import { SOIL_TYPES } from './soil-types.js';

const POLYGON_EXAMPLE = {
  type: 'Polygon',
  coordinates: [
    [
      [-9.2364, 32.2994],
      [-9.2341, 32.2994],
      [-9.2341, 32.3012],
      [-9.2364, 32.3012],
      [-9.2364, 32.2994],
    ],
  ],
};

/** Replaces the outline by its stored form. One that is not valid becomes null, and is refused. */
const IsPolygon = () => (target: object, propertyName: string) => {
  Transform(({ value }: { value: unknown }) => parsePolygon(value))(
    target,
    propertyName,
  );
  registerDecorator({
    name: 'isPolygon',
    target: target.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) => value != null,
      defaultMessage: () =>
        'polygon must be a closed GeoJSON polygon, without holes or crossing sides',
    },
  });
};

const IsSowingDate = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'isSowingDate',
    target: target.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && isSowingDate(value),
      defaultMessage: () =>
        'sowingDate must be a day such as 2026-11-15, at most a year from now',
    },
  });

export class ActiveCropDto {
  @ApiProperty({
    example: 'SOFT_WHEAT',
    description: 'Code donné par GET /api/crops',
  })
  @IsString()
  @Matches(/^[A-Z_]{1,40}$/)
  code: string;

  @ApiProperty({
    format: 'date',
    example: '2026-11-15',
    description: 'Date de semis ou de plantation',
  })
  @IsSowingDate()
  sowingDate: string;
}

export class CreateParcelDto {
  @ApiProperty({ example: 'Bir Nord' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 60)
  name: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Contour GeoJSON (longitude, latitude), fermé et sans trou',
    example: POLYGON_EXAMPLE,
  })
  @IsPolygon()
  polygon: Polygon;

  @ApiProperty({ enum: SOIL_TYPES, example: 'HAMRI' })
  @IsIn(SOIL_TYPES)
  soilType: string;

  @ApiProperty({ enum: IrrigationType, enumName: 'IrrigationType' })
  @IsEnum(IrrigationType)
  irrigationSystem: IrrigationType;

  @ApiPropertyOptional({
    type: ActiveCropDto,
    nullable: true,
    description: 'Culture en place, vide pour une parcelle nue',
  })
  @ValidateIf((parcel: CreateParcelDto) => parcel.crop != null)
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => ActiveCropDto)
  crop?: ActiveCropDto | null;
}

export class UpdateParcelDto extends PartialType(CreateParcelDto, {
  // A null name is refused, an absent one is left unchanged.
  skipNullProperties: false,
}) {}

export type ParcelWithCrop = Parcel & {
  /** Only the season in progress. */
  cropRotations: (CropRotation & { crop: Crop })[];
};

export class ParcelDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Bir Nord' })
  name: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: POLYGON_EXAMPLE,
  })
  polygon: Polygon;

  @ApiProperty({ example: 4.3249, description: 'Calculée à partir du contour' })
  areaHectares: number;

  @ApiProperty({ enum: SOIL_TYPES })
  soilType: string;

  @ApiProperty({ enum: IrrigationType, enumName: 'IrrigationType' })
  irrigationSystem: IrrigationType;

  @ApiProperty()
  isArchived: boolean;

  @ApiProperty({ type: ActiveCropDto, nullable: true })
  crop: ActiveCropDto | null;

  static from(parcel: ParcelWithCrop): ParcelDto {
    const { id, name, areaHectares, soilType, irrigationSystem, isArchived } =
      parcel;
    const current = parcel.cropRotations.at(0);
    return {
      id,
      name,
      // Checked by parsePolygon before it was stored.
      polygon: parcel.polygonGeoJson as unknown as Polygon,
      areaHectares,
      soilType,
      irrigationSystem,
      isArchived,
      crop: current
        ? { code: current.crop.code, sowingDate: toDay(current.sowingDate) }
        : null,
    };
  }
}

@ApiSchema({ name: 'CropDto' })
export class CropDto {
  @ApiProperty({ example: 'SOFT_WHEAT' })
  code: string;

  @ApiProperty({ example: 'Blé tendre' })
  name: string;

  @ApiProperty({ example: 'Poaceae' })
  family: string;

  static from({ code, name, family }: Crop): CropDto {
    return { code, name, family };
  }
}
