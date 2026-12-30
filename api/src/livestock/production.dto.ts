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
import { ProductionType } from '../generated/prisma/client.js';
import { toDay } from '../parcels/season.js';
import { type AverageYield, perAnimal } from './yield.js';

const MAX_QUANTITY = 1_000_000;
/** The best dairy cows give about 60 liters: above, it is a slip of the finger. */
const MAX_LITERS_PER_ANIMAL = 100;

export type ProductionDay = {
  date: Date;
  quantity: number;
  animalCount: number;
  brokenEggs: number | null;
  /** What was given during a withdrawal period, whose sale is not allowed. */
  withheld: number;
  /** For milk measured animal by animal. */
  animals: {
    animalId: string;
    tagNumber: string;
    quantity: number;
    isWithheld: boolean;
  }[];
};

export type HerdProduction = {
  type: ProductionType;
  /** The latest first. */
  days: ProductionDay[];
  week: AverageYield | null;
  weekBefore: AverageYield | null;
};

export class AnimalMilkDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  animalId: string;

  @ApiProperty({ example: 18.5, description: 'Litres' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_LITERS_PER_ANIMAL)
  quantity: number;
}

/** Everything that the herd gave on a day. It replaces what was written before. */
export class SaveProductionDto {
  @ApiPropertyOptional({
    example: 512,
    description:
      'Œufs ramassés, cassés compris, ou litres de tout le troupeau. Vide si le lait est noté par animal',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_QUANTITY)
  quantity?: number;

  @ApiPropertyOptional({
    example: 24,
    description: 'Animaux traits, pour le lait de tout le troupeau',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY)
  animalCount?: number;

  @ApiPropertyOptional({ example: 6, description: 'Pour les œufs seulement' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_QUANTITY)
  brokenEggs?: number;

  @ApiPropertyOptional({
    type: [AnimalMilkDto],
    description: 'Lait animal par animal',
  })
  @IsOptional()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique((animal?: AnimalMilkDto) => animal?.animalId)
  @ValidateNested({ each: true })
  @Type(() => AnimalMilkDto)
  animals?: AnimalMilkDto[];
}

export class AverageYieldDto {
  @ApiProperty({ example: 512.4 })
  quantityPerDay: number;

  @ApiProperty({
    example: 0.88,
    description: 'Litres par animal trait, ou œufs par poule présente',
  })
  perAnimal: number;
}

export class AnimalMilkDetailDto extends AnimalMilkDto {
  @ApiProperty({ example: 'MA 0412' })
  tagNumber: string;

  @ApiProperty({ description: 'Pendant un délai d’attente' })
  isWithheld: boolean;
}

export class ProductionDayDto {
  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ example: 512, description: 'Litres ou œufs' })
  quantity: number;

  @ApiProperty({ example: 573, description: 'Animaux traits, ou présents' })
  animalCount: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0.894,
    description:
      'Litres par animal trait, ou taux de ponte (0,894 pour 89,4 %)',
  })
  perAnimal: number | null;

  @ApiProperty({ type: Number, nullable: true })
  brokenEggs: number | null;

  @ApiProperty({
    description: 'Partie donnée pendant un délai d’attente : à ne pas vendre',
  })
  withheld: number;

  @ApiProperty({ type: [AnimalMilkDetailDto] })
  animals: AnimalMilkDetailDto[];
}

export class HerdProductionDto {
  @ApiProperty({ enum: ProductionType, enumName: 'ProductionType' })
  type: ProductionType;

  @ApiProperty({
    type: [ProductionDayDto],
    description: 'Les 90 derniers jours notés, le plus récent en premier',
  })
  days: ProductionDayDto[];

  @ApiProperty({
    type: AverageYieldDto,
    nullable: true,
    description: 'Moyenne des sept derniers jours',
  })
  week: AverageYieldDto | null;

  @ApiProperty({
    type: AverageYieldDto,
    nullable: true,
    description: 'Moyenne des sept jours d’avant',
  })
  weekBefore: AverageYieldDto | null;

  static from({ days, ...production }: HerdProduction): HerdProductionDto {
    return {
      ...production,
      days: days.map((day) => ({
        ...day,
        date: toDay(day.date),
        perAnimal: perAnimal(day),
      })),
    };
  }
}
