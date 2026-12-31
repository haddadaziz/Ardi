import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { Weighing } from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { toDay } from '../parcels/season.js';
import type { FeedConversion } from './growth.js';

const IsWeight = () => (target: object, key: string) => {
  IsNumber({ maxDecimalPlaces: 3 })(target, key);
  Min(0.001)(target, key);
  Max(2000)(target, key);
};

export type HerdGrowth = {
  /** The latest first. */
  weighings: (Weighing & {
    animalTag: string | null;
    dailyGain: number | null;
  })[];
  conversion: FeedConversion | null;
};

export class AnimalWeightDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  animalId: string;

  @ApiProperty({ example: 412.5, description: 'Kilos' })
  @IsWeight()
  weightKg: number;
}

export class RecordWeighingDto {
  @ApiProperty({ format: 'date', example: '2026-12-28' })
  @IsPastDay()
  date: string;

  @ApiPropertyOptional({
    type: [AnimalWeightDto],
    description: 'Pour un suivi animal par animal',
  })
  @IsOptional()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique((animal?: AnimalWeightDto) => animal?.animalId)
  @ValidateNested({ each: true })
  @Type(() => AnimalWeightDto)
  animals?: AnimalWeightDto[];

  @ApiPropertyOptional({
    example: 1.85,
    description: 'Poids moyen d’un animal, pour un suivi par lot',
  })
  @IsOptional()
  @IsWeight()
  weightKg?: number;

  @ApiPropertyOptional({
    example: 20,
    description: 'Animaux pesés, pour un suivi par lot',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  animalCount?: number;
}

export class WeighingDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  animalId: string | null;

  @ApiProperty({ type: String, nullable: true })
  animalTag: string | null;

  @ApiProperty({ example: 1.85, description: 'Kilos, en moyenne pour un lot' })
  weightKg: number;

  @ApiProperty({ example: 20, description: 'Animaux pesés' })
  animalCount: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 62,
    description: 'Grammes gagnés par jour depuis la pesée d’avant',
  })
  dailyGain: number | null;
}

export class FeedConversionDto {
  @ApiProperty({ format: 'date' })
  from: string;

  @ApiProperty({ format: 'date' })
  to: string;

  @ApiProperty({ example: 1840, description: 'Aliment distribué, en kilos' })
  feedKg: number;

  @ApiProperty({ example: 1.82, description: 'Kilos d’aliment par kilo gagné' })
  ratio: number;
}

export class HerdGrowthDto {
  @ApiProperty({
    type: [WeighingDto],
    description: 'De la plus récente à la plus ancienne',
  })
  weighings: WeighingDto[];

  @ApiProperty({
    type: FeedConversionDto,
    nullable: true,
    description:
      'Indice de consommation d’une bande de volailles, entre la première et la dernière pesée',
  })
  conversion: FeedConversionDto | null;

  static from({ weighings, conversion }: HerdGrowth): HerdGrowthDto {
    return {
      weighings: weighings.map((one) => ({
        id: one.id,
        date: toDay(one.date),
        animalId: one.animalId,
        animalTag: one.animalTag,
        weightKg: one.weightKg.toNumber(),
        animalCount: one.animalCount,
        dailyGain: one.dailyGain,
      })),
      conversion: conversion && {
        ...conversion,
        from: toDay(conversion.from),
        to: toDay(conversion.to),
      },
    };
  }
}
