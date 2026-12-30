import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { OptionalText } from '../common/validation/optional-text.js';
import {
  type Animal,
  type Breeding,
  BreedingType,
  type Herd,
} from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { toDay } from '../parcels/season.js';
import { expectedBirthOf } from './gestation.js';
import { isExit } from './headcount.js';
import { UpdateAnimalDto } from './herd.dto.js';

const MAX_YOUNG = 10;

export class AddBreedingDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'La mère, pour un suivi animal par animal',
  })
  @IsOptional()
  @IsUUID()
  animalId?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 30,
    description: 'Femelles mises à la reproduction, pour un suivi par lot',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  females?: number | null;

  @ApiProperty({ enum: BreedingType, enumName: 'BreedingType' })
  @IsEnum(BreedingType)
  type: BreedingType;

  @ApiProperty({
    format: 'date',
    example: '2026-10-02',
    description: 'Premier jour, quand les mâles restent avec le lot',
  })
  @IsPastDay()
  date: string;

  /** Name or tag of the male, or reference of the semen. */
  @OptionalText(60)
  sire?: string | null;

  @OptionalText(300)
  notes?: string | null;
}

export class YoungDto extends PickType(UpdateAnimalDto, [
  'tagNumber',
  'name',
  'sex',
]) {}

export class RecordBirthDto {
  @ApiProperty({ format: 'date', example: '2026-12-28' })
  @IsPastDay()
  date: string;

  @ApiPropertyOptional({
    type: [YoungDto],
    description:
      'Petits nés vivants, pour un suivi animal par animal. Vide s’il n’y en a pas',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_YOUNG)
  @ArrayUnique((young?: YoungDto) => young?.tagNumber)
  @ValidateNested({ each: true })
  @Type(() => YoungDto)
  young?: YoungDto[];

  @ApiPropertyOptional({
    example: 12,
    description: 'Petits nés vivants, pour un suivi par lot',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  quantity?: number;

  @ApiPropertyOptional({
    description: 'Pour un lot : toutes les mises bas sont terminées',
  })
  @IsOptional()
  @IsBoolean()
  isOver?: boolean;
}

export class FailBreedingDto {
  @ApiProperty({ format: 'date', example: '2026-12-28' })
  @IsPastDay()
  date: string;
}

const STATUSES = ['EXPECTED', 'BIRTH', 'FAILED', 'GONE'] as const;
type BreedingStatus = (typeof STATUSES)[number];

export type BreedingWithBirths = Breeding & {
  herd: Pick<Herd, 'species'>;
  animal:
    | (Pick<Animal, 'tagNumber' | 'name' | 'herdId'> & {
        movements: { type: string }[];
      })
    | null;
  births: {
    quantity: number;
    animal: Pick<Animal, 'id' | 'tagNumber' | 'herdId'> | null;
  }[];
};

export class BornAnimalDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'MA 0703' })
  tagNumber: string;

  @ApiProperty({ format: 'uuid', description: 'Son troupeau aujourd’hui' })
  herdId: string;
}

export class BreedingDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    format: 'uuid',
    description: 'Troupeau de la mère aujourd’hui, ou le lot',
  })
  herdId: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  animalId: string | null;

  @ApiProperty({ type: String, nullable: true })
  animalTag: string | null;

  @ApiProperty({ type: String, nullable: true })
  animalName: string | null;

  @ApiProperty({ enum: BreedingType, enumName: 'BreedingType' })
  type: BreedingType;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ example: 1 })
  females: number;

  @ApiProperty({ type: String, nullable: true })
  sire: string | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({
    format: 'date',
    description:
      'Calculée selon l’espèce. Pour un lot, les premières mises bas',
  })
  expectedOn: string;

  @ApiProperty({
    enum: STATUSES,
    description: 'GONE : la mère a quitté l’exploitation avant de mettre bas',
  })
  status: BreedingStatus;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  closedOn: string | null;

  @ApiProperty({ example: 1, description: 'Petits nés vivants' })
  born: number;

  @ApiProperty({
    type: [BornAnimalDto],
    description: 'Vide pour un suivi par lot',
  })
  young: BornAnimalDto[];

  static from(breeding: BreedingWithBirths): BreedingDto {
    const { id, animalId, animal, type, date, females, births } = breeding;
    const { sire, notes, outcome, closedOn, herd } = breeding;
    const isGone = animal?.movements.some(({ type }) => isExit(type)) ?? false;
    return {
      id,
      herdId: animal?.herdId ?? breeding.herdId,
      animalId,
      animalTag: animal?.tagNumber ?? null,
      animalName: animal?.name ?? null,
      type,
      date: toDay(date),
      females,
      sire,
      notes,
      expectedOn: toDay(expectedBirthOf(herd.species, date)),
      status: outcome ?? (isGone ? 'GONE' : 'EXPECTED'),
      closedOn: closedOn && toDay(closedOn),
      born: births.reduce((sum, { quantity }) => sum + quantity, 0),
      young: births.flatMap(({ animal }) => animal ?? []),
    };
  }
}
