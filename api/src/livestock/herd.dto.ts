import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmptyObject,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { NormalizeSpaces } from '../common/validation/normalize.js';
import { OptionalText } from '../common/validation/optional-text.js';
import {
  type Animal,
  AnimalSex,
  type Grazing,
  type HerdMovement,
  HerdMovementType,
  HerdTracking,
  Species,
} from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { toDay } from '../parcels/season.js';
import {
  ENTRY_TYPES,
  type EntryType,
  EXIT_TYPES,
  type ExitType,
  isExit,
} from './headcount.js';
import type { HerdSummary } from './livestock-rules.js';

const MAX_ANIMALS = 1_000_000;

const Amount = (description: string) => (target: object, key: string) => {
  ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 4200,
    description: `${description}, en dirhams. Réservé au gérant`,
  })(target, key);
  IsOptional()(target, key);
  IsNumber({ maxDecimalPlaces: 2 })(target, key);
  Min(0)(target, key);
  Max(1_000_000_000)(target, key);
};

/** The first animals of a batch. */
export class HerdEntryDto {
  @ApiProperty({ enum: ENTRY_TYPES })
  @IsIn(ENTRY_TYPES)
  type: EntryType;

  @ApiProperty({ format: 'date', example: '2026-11-15' })
  @IsPastDay()
  date: string;

  @ApiProperty({ example: 400 })
  @IsInt()
  @Min(1)
  @Max(MAX_ANIMALS)
  quantity: number;

  @Amount('Prix total, pour un achat seulement')
  amount?: number | null;
}

export class CreateHerdDto {
  @ApiProperty({ example: 'Pondeuses 2026' })
  @NormalizeSpaces()
  @IsString()
  @Length(2, 60)
  name: string;

  @ApiProperty({ enum: Species, enumName: 'Species' })
  @IsEnum(Species)
  species: Species;

  @ApiProperty({
    enum: HerdTracking,
    enumName: 'HerdTracking',
    description:
      'Animal par animal pour les bovins et camelins, par lot pour les volailles, au choix pour les ovins et caprins',
  })
  @IsEnum(HerdTracking)
  tracking: HerdTracking;

  @OptionalText(60)
  breed?: string | null;

  @OptionalText(120)
  origin?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Vide pour un troupeau sans bâtiment',
  })
  @IsOptional()
  @IsUUID()
  buildingId?: string | null;

  @ApiPropertyOptional({
    type: HerdEntryDto,
    nullable: true,
    description: 'Premiers animaux, pour un suivi par lot seulement',
  })
  @IsOptional()
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => HerdEntryDto)
  entry?: HerdEntryDto | null;
}

/** The species and the way to count cannot change: the animals depend on them. */
export class UpdateHerdDto extends PartialType(
  OmitType(CreateHerdDto, ['species', 'tracking', 'entry']),
  { skipNullProperties: false },
) {}

const RECORDED_TYPES = [...ENTRY_TYPES, ...EXIT_TYPES, 'TRANSFER'] as const;

export class RecordMovementDto {
  @ApiProperty({ enum: RECORDED_TYPES })
  @IsIn(RECORDED_TYPES)
  type: EntryType | ExitType | 'TRANSFER';

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  date: string;

  @ApiPropertyOptional({ description: 'Pour un suivi par lot' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_ANIMALS)
  quantity?: number;

  @ApiPropertyOptional({
    type: [String],
    description: 'Pour un suivi animal par animal',
  })
  @IsOptional()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  animalIds?: string[];

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Troupeau d’arrivée d’un transfert',
  })
  @IsOptional()
  @IsUUID()
  toHerdId?: string;

  @Amount('Prix total de ces animaux, pour un achat, une vente ou un abattage')
  amount?: number | null;

  @OptionalText(300)
  notes?: string | null;
}

/** The rest of a movement is taken back, then written again. */
export class UpdateMovementDto {
  @Amount('Prix total de ces animaux, vide s’il n’est pas connu')
  amount?: number | null;
}

export class UpdateAnimalDto {
  @ApiProperty({
    example: 'MA 0412',
    description: 'Unique dans l’exploitation',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.trim().replace(/\s+/g, ' ').toUpperCase()
      : value,
  )
  @IsString()
  @Matches(/^[\p{L}\p{N}][\p{L}\p{N} ./-]{0,29}$/u)
  tagNumber: string;

  @OptionalText(40)
  nationalId?: string | null;

  @OptionalText(60)
  name?: string | null;

  @OptionalText(60)
  breed?: string | null;

  @ApiProperty({ enum: AnimalSex, enumName: 'AnimalSex' })
  @IsEnum(AnimalSex)
  sex: AnimalSex;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Obligatoire pour une naissance dans l’exploitation',
  })
  @IsOptional()
  @IsPastDay()
  birthDate?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  motherId?: string | null;
}

export class AddAnimalDto extends UpdateAnimalDto {
  @ApiProperty({ enum: ENTRY_TYPES })
  @IsIn(ENTRY_TYPES)
  entryType: EntryType;

  @ApiPropertyOptional({
    format: 'date',
    description: 'Arrivée. Pour une naissance, c’est la date de naissance',
  })
  @IsOptional()
  @IsPastDay()
  entryDate?: string;

  @Amount('Prix de l’animal, pour un achat seulement')
  amount?: number | null;
}

export class StartGrazingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  parcelId: string;

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  @IsPastDay()
  startDate: string;
}

export class EndGrazingDto {
  @ApiProperty({ format: 'date', example: '2026-12-28' })
  @IsPastDay()
  endDate: string;
}

export class GrazingDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  parcelId: string;

  @ApiProperty({ format: 'date' })
  startDate: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  endDate: string | null;

  static from({ id, parcelId, startDate, endDate }: Grazing): GrazingDto {
    return {
      id,
      parcelId,
      startDate: toDay(startDate),
      endDate: endDate && toDay(endDate),
    };
  }
}

export class HerdDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Pondeuses 2026' })
  name: string;

  @ApiProperty({ enum: Species, enumName: 'Species' })
  species: Species;

  @ApiProperty({ enum: HerdTracking, enumName: 'HerdTracking' })
  tracking: HerdTracking;

  @ApiProperty({ type: String, nullable: true })
  breed: string | null;

  @ApiProperty({ type: String, nullable: true })
  origin: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  buildingId: string | null;

  @ApiProperty({ example: 396, description: 'Calculé à partir des mouvements' })
  headcount: number;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Premier mouvement, vide pour un troupeau sans animaux',
  })
  arrivalDate: string | null;

  @ApiProperty({
    type: GrazingDto,
    nullable: true,
    description: 'Pâturage en cours',
  })
  grazing: GrazingDto | null;

  static from(herd: HerdSummary): HerdDto {
    const { id, name, species, tracking, breed, origin, buildingId } = herd;
    const { headcount, arrivalDate } = herd;
    const grazing = herd.grazings.find(({ endDate }) => !endDate);
    return {
      id,
      name,
      species,
      tracking,
      breed,
      origin,
      buildingId,
      headcount,
      arrivalDate: arrivalDate && toDay(arrivalDate),
      grazing: grazing ? GrazingDto.from(grazing) : null,
    };
  }
}

const ANIMAL_STATUSES = ['ACTIVE', ...EXIT_TYPES] as const;

export type AnimalWithMovements = Animal & {
  mother: Pick<Animal, 'tagNumber'> | null;
  movements: Pick<HerdMovement, 'type'>[];
  photo: { updatedAt: Date } | null;
};

export class AnimalDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'MA 0412' })
  tagNumber: string;

  @ApiProperty({ type: String, nullable: true })
  nationalId: string | null;

  @ApiProperty({ type: String, nullable: true })
  name: string | null;

  @ApiProperty({ type: String, nullable: true })
  breed: string | null;

  @ApiProperty({ enum: AnimalSex, enumName: 'AnimalSex' })
  sex: AnimalSex;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  birthDate: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  motherId: string | null;

  @ApiProperty({ type: String, nullable: true })
  motherTag: string | null;

  @ApiProperty({
    enum: ANIMAL_STATUSES,
    description: 'Présent, ou raison de son départ',
  })
  status: 'ACTIVE' | ExitType;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Jour et heure de sa photo, vide s’il n’en a pas',
  })
  photoAt: Date | null;

  static from(animal: AnimalWithMovements): AnimalDto {
    const { id, tagNumber, nationalId, name, breed, sex } = animal;
    const { birthDate, motherId, mother, movements } = animal;
    return {
      id,
      tagNumber,
      nationalId,
      name,
      breed,
      sex,
      birthDate: birthDate && toDay(birthDate),
      motherId,
      motherTag: mother?.tagNumber ?? null,
      status: movements.map(({ type }) => type).find(isExit) ?? 'ACTIVE',
      photoAt: animal.photo?.updatedAt ?? null,
    };
  }
}

export type MovementWithDetails = HerdMovement & {
  animal: Pick<Animal, 'tagNumber'> | null;
  /** The herd at the other side of a transfer. */
  otherHerd: string | null;
};

export class MovementDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: HerdMovementType, enumName: 'HerdMovementType' })
  type: HerdMovementType;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ example: 4, description: 'Toujours positif' })
  quantity: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Prix total d’un achat, d’une vente ou d’un abattage. Réservé au gérant',
  })
  amount: number | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  animalId: string | null;

  @ApiProperty({ type: String, nullable: true })
  animalTag: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Nom de l’autre troupeau d’un transfert',
  })
  otherHerd: string | null;

  static from(movement: MovementWithDetails, withPrices: boolean): MovementDto {
    const { id, type, date, quantity, notes, animalId } = movement;
    return {
      id,
      type,
      date: toDay(date),
      quantity,
      amount: withPrices ? (movement.amount?.toNumber() ?? null) : null,
      notes,
      animalId,
      animalTag: movement.animal?.tagNumber ?? null,
      otherHerd: movement.otherHerd,
    };
  }
}

export type HerdDetail = {
  herd: HerdSummary;
  animals: AnimalWithMovements[];
  movements: MovementWithDetails[];
  grazings: Grazing[];
};

export class HerdDetailDto extends HerdDto {
  @ApiProperty({
    type: [AnimalDto],
    description: 'Vide pour un suivi par lot. Les animaux partis restent',
  })
  animals: AnimalDto[];

  @ApiProperty({
    type: [MovementDto],
    description: 'Du plus récent au premier',
  })
  movements: MovementDto[];

  @ApiProperty({ type: [GrazingDto], description: 'Du plus récent au premier' })
  grazings: GrazingDto[];

  static fromDetail(detail: HerdDetail, withPrices: boolean): HerdDetailDto {
    const { ...summary } = HerdDto.from(detail.herd);
    return {
      ...summary,
      animals: detail.animals.map((animal) => AnimalDto.from(animal)),
      movements: detail.movements.map((movement) =>
        MovementDto.from(movement, withPrices),
      ),
      grazings: detail.grazings.map((grazing) => GrazingDto.from(grazing)),
    };
  }
}
