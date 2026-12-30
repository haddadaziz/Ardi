import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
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
import { IsPolygon, POLYGON_EXAMPLE } from '../common/geo/is-polygon.js';
import type { Polygon } from '../common/geo/polygon.js';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import {
  type Crop,
  type CropIssue,
  type CropRotation,
  IrrigationType,
  type Parcel,
  type SoilAnalysis,
  type Task,
} from '../generated/prisma/client.js';
import { DarDto } from './dar.dto.js';
import {
  HEALTH_LEVELS,
  type HealthLevel,
  summarizeHealth,
} from './health-rules.js';
import { findRotationAlert, type RotationAlert } from './rotation.js';
import { isSowingDate, toDay } from './season.js';
import { diagnoseSoil, SOIL_LEVELS, type SoilLevel } from './soil-rules.js';
import { SOIL_TYPES } from './soil-types.js';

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

export type Season = CropRotation & { crop: Crop };

export type ParcelWithSeasons = Parcel & {
  /** The latest first. The one in progress has no end date. */
  cropRotations: Season[];
  /** Only the latest one. */
  soilAnalyses: SoilAnalysis[];
  /** Only those that last. */
  issues: CropIssue[];
  /** Only the treatment that blocks a harvest today, if there is one. */
  tasks: Task[];
};

export class SeasonDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '2026-2027', description: 'De septembre à août' })
  season: string;

  @ApiProperty({ example: 'SOFT_WHEAT' })
  code: string;

  @ApiProperty({ format: 'date', example: '2026-11-15' })
  sowingDate: string;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Vide pour la culture en place',
  })
  endDate: string | null;

  static from({ id, season, crop, sowingDate, endDate }: Season): SeasonDto {
    return {
      id,
      season,
      code: crop.code,
      sowingDate: toDay(sowingDate),
      endDate: endDate && toDay(endDate),
    };
  }
}

export class RotationAlertDto implements RotationAlert {
  @ApiProperty({
    enum: ['SAME_CROP', 'SAME_FAMILY'],
    description: 'Même culture que la saison précédente, ou même famille',
  })
  kind: RotationAlert['kind'];

  @ApiProperty({
    example: 2,
    description: 'Saisons de suite, celle-ci comprise',
  })
  seasons: number;
}

export class SoilSummaryDto {
  @ApiProperty({ format: 'date', example: '2026-10-12' })
  analysisDate: string;

  @ApiProperty({
    enum: SOIL_LEVELS,
    description: 'Pour la culture en place : bon, à surveiller ou à corriger',
  })
  level: SoilLevel;

  @ApiProperty({ example: 2, description: 'Valeurs à surveiller' })
  alerts: number;
}

export class HealthSummaryDto {
  @ApiProperty({
    enum: HEALTH_LEVELS,
    description: 'Rien de signalé, à surveiller, ou attaque forte',
  })
  level: HealthLevel;

  @ApiProperty({
    type: [String],
    example: ['Mildiou'],
    description: 'Maladies et ravageurs présents, le plus grave d’abord',
  })
  issues: string[];
}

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

  @ApiProperty({
    type: [SeasonDto],
    description: 'Historique, de la saison la plus récente à la plus ancienne',
  })
  seasons: SeasonDto[];

  @ApiProperty({
    type: RotationAlertDto,
    nullable: true,
    description: 'Alerte de monoculture sur la culture en place',
  })
  rotationAlert: RotationAlertDto | null;

  @ApiProperty({
    type: SoilSummaryDto,
    nullable: true,
    description: 'État du sol selon la dernière analyse',
  })
  soil: SoilSummaryDto | null;

  @ApiProperty({ type: HealthSummaryDto })
  health: HealthSummaryDto;

  @ApiProperty({
    type: DarDto,
    nullable: true,
    description: 'Traitement qui interdit de récolter aujourd’hui',
  })
  dar: DarDto | null;

  static from(parcel: ParcelWithSeasons): ParcelDto {
    const { id, name, areaHectares, soilType, irrigationSystem, isArchived } =
      parcel;
    const { cropRotations } = parcel;
    const current = cropRotations.find(({ endDate }) => !endDate);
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
      seasons: cropRotations.map((season) => SeasonDto.from(season)),
      rotationAlert: current
        ? findRotationAlert(
            current,
            cropRotations.filter((season) => season !== current),
          )
        : null,
      soil: summarizeSoil(parcel, current?.crop ?? null),
      health: summarizeHealth(parcel.issues),
      dar: DarDto.from(parcel.tasks.at(0)),
    };
  }
}

function summarizeSoil(
  parcel: ParcelWithSeasons,
  crop: Crop | null,
): SoilSummaryDto | null {
  const latest = parcel.soilAnalyses.at(0);
  if (!latest) return null;
  const { level, measures } = diagnoseSoil(latest, crop, parcel);
  return {
    analysisDate: toDay(latest.analysisDate),
    level,
    alerts: measures.filter(({ level }) => level && level !== 'GOOD').length,
  };
}

@ApiSchema({ name: 'CropDto' })
export class CropDto {
  @ApiProperty({ example: 'SOFT_WHEAT' })
  code: string;

  @ApiProperty({ example: 'Blé tendre' })
  name: string;

  @ApiProperty({ example: 'Poaceae' })
  family: string;

  @ApiProperty({ description: 'Verger ou vigne, en place pour des années' })
  isPerennial: boolean;

  static from({ code, name, family, isPerennial }: Crop): CropDto {
    return { code, name, family, isPerennial };
  }
}
