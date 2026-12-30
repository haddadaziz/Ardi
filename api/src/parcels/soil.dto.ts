import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  type Crop,
  type Parcel,
  SalinityMethod,
  type SoilAnalysis,
} from '../generated/prisma/client.js';
import { IsPastDay } from './season.dto.js';
import { toDay } from './season.js';
import {
  type Advice,
  ADVICE_KINDS,
  diagnoseSoil,
  type Measure,
  MEASURE_STATUSES,
  MEASURES,
  SOIL_LEVELS,
  type SoilLevel,
} from './soil-rules.js';

/** The limits are far above any real soil: they catch a wrong unit. */
export class SaveSoilAnalysisDto {
  @ApiProperty({
    format: 'date',
    example: '2026-10-12',
    description: 'Date de l’analyse, une seule par jour et par parcelle',
  })
  @IsPastDay()
  analysisDate: string;

  @ApiProperty({ example: 7.9, minimum: 3, maximum: 11 })
  @IsNumber()
  @Min(3)
  @Max(11)
  ph: number;

  @ApiProperty({ example: 14, description: 'Azote minéral, en mg/kg' })
  @IsNumber()
  @Min(0)
  @Max(500)
  nitrogenN: number;

  @ApiProperty({ example: 15, description: 'P2O5 Olsen, en mg/kg' })
  @IsNumber()
  @Min(0)
  @Max(1000)
  phosphorusP: number;

  @ApiProperty({ example: 260, description: 'K2O échangeable, en mg/kg' })
  @IsNumber()
  @Min(0)
  @Max(5000)
  potassiumK: number;

  @ApiProperty({ example: 1.4, description: 'En %' })
  @IsNumber()
  @Min(0)
  @Max(100)
  organicMatter: number;

  @ApiProperty({
    example: 1.8,
    description: 'Conductivité électrique, en dS/m (ou mS/cm)',
  })
  @IsNumber()
  @Min(0)
  @Max(100)
  salinityEC: number;

  @ApiProperty({
    enum: SalinityMethod,
    enumName: 'SalinityMethod',
    description:
      'Méthode du laboratoire : pâte saturée, ou extrait 1/5 qu’Ardi convertit',
  })
  @IsEnum(SalinityMethod)
  salinityMethod: SalinityMethod;
}

export class SoilQueryDto {
  @ApiPropertyOptional({
    example: 'TOMATO',
    description: 'Culture à comparer, celle en place par défaut',
  })
  @IsOptional()
  @Matches(/^[A-Z_]{1,40}$/)
  crop?: string;
}

export class MeasureDto implements Measure {
  @ApiProperty({ enum: MEASURES })
  name: Measure['name'];

  @ApiProperty({ description: 'La salinité est ramenée à la pâte saturée' })
  value: number;

  @ApiProperty({ type: Number, nullable: true })
  min: number | null;

  @ApiProperty({ type: Number, nullable: true })
  max: number | null;

  @ApiProperty({ enum: MEASURE_STATUSES, nullable: true })
  status: Measure['status'];

  @ApiProperty({ enum: SOIL_LEVELS, nullable: true })
  level: SoilLevel | null;
}

export class AdviceDto implements Advice {
  @ApiProperty({ enum: ADVICE_KINDS })
  kind: Advice['kind'];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'kg/ha de N, P2O5, K2O, ou de fumier',
  })
  dosePerHectare: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'kg pour toute la parcelle',
  })
  dose: number | null;
}

export class SoilAnalysisDto extends SaveSoilAnalysisDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: SOIL_LEVELS })
  level: SoilLevel;

  @ApiProperty({ type: [MeasureDto] })
  measures: MeasureDto[];

  @ApiProperty({ type: [AdviceDto] })
  advice: AdviceDto[];

  static from(
    analysis: SoilAnalysis,
    crop: Crop | null,
    parcel: Parcel,
  ): SoilAnalysisDto {
    return {
      id: analysis.id,
      analysisDate: toDay(analysis.analysisDate),
      ph: analysis.ph,
      nitrogenN: analysis.nitrogenN,
      phosphorusP: analysis.phosphorusP,
      potassiumK: analysis.potassiumK,
      organicMatter: analysis.organicMatter,
      salinityEC: analysis.salinityEC,
      salinityMethod: analysis.salinityMethod,
      ...diagnoseSoil(analysis, crop, parcel),
    };
  }
}

export class SoilAnalysesDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'TOMATO',
    description: 'Culture comparée, vide pour une parcelle nue',
  })
  crop: string | null;

  @ApiProperty({
    type: [SoilAnalysisDto],
    description: 'De la plus récente à la plus ancienne',
  })
  analyses: SoilAnalysisDto[];
}
