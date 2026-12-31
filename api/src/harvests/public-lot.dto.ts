import { ApiProperty } from '@nestjs/swagger';
import { REGIONS } from '../farms/regions.js';
import {
  type AnimalLot,
  type Farm,
  FarmType,
  type Herd,
  ProductionType,
  QualityGrade,
  Species,
  type Task,
} from '../generated/prisma/client.js';
import { toDay } from '../parcels/season.js';
import type { LotWithCrop } from './harvest.dto.js';

/** The works that a buyer can see. The others say nothing about the product. */
export const PUBLIC_WORKS = [
  'FERTILIZATION',
  'IRRIGATION',
  'WEEDING',
  'PHYTO_TREATMENT',
] as const;

const STEPS = ['SOWING', ...PUBLIC_WORKS] as const;

/** Only what the public page needs from a work. */
export type PublicWork = Pick<Task, 'type' | 'completedAt' | 'darEndDate'>;

export type PublicLot = LotWithCrop & {
  farm: Pick<Farm, 'name' | 'region' | 'type'>;
  /** Done on the crop before the harvest, the oldest first. */
  works: PublicWork[];
};

class StepDto {
  @ApiProperty({ example: 4, description: 'Nombre de fois' })
  count: number;

  @ApiProperty({ format: 'date', example: '2026-09-02' })
  from: string;

  @ApiProperty({ format: 'date', example: '2026-12-10' })
  to: string;
}

export class PublicTreatmentDto {
  @ApiProperty({ format: 'date', example: '2026-12-10' })
  treatedOn: string;

  @ApiProperty({
    format: 'date',
    example: '2026-12-17',
    description: 'Premier jour où la récolte était de nouveau permise',
  })
  endDate: string;
}

/** Read by anyone who scans the QR code: no price, no person, no position, no id. */
class LotDto {
  @ApiProperty({ example: 'ARDI-7K4M-9QXT' })
  lotCode: string;

  @ApiProperty({ enum: QualityGrade, enumName: 'QualityGrade' })
  qualityGrade: QualityGrade;

  @ApiProperty({ enum: REGIONS, example: 'MARRAKECH_SAFI' })
  region: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Nom de la coopérative. Vide pour une exploitation individuelle, dont le nom est souvent celui d’une personne',
  })
  cooperative: string | null;

  @ApiProperty({
    type: PublicTreatmentDto,
    nullable: true,
    description: 'Le traitement dont le délai a fini le plus tard',
  })
  treatment: PublicTreatmentDto | null;
}

export class PublicStepDto extends StepDto {
  @ApiProperty({ enum: STEPS, example: 'IRRIGATION' })
  type: (typeof STEPS)[number];
}

export class PublicLotDto extends LotDto {
  @ApiProperty({ enum: ['CROP'] })
  kind: 'CROP';

  @ApiProperty({ example: 'TOMATO' })
  cropCode: string;

  @ApiProperty({ format: 'date', example: '2026-12-28' })
  harvestDate: string;

  @ApiProperty({
    description: 'Délai avant récolte (DAR) des traitements enregistrés',
  })
  isDarRespected: boolean;

  @ApiProperty({
    type: [PublicStepDto],
    description: 'Travaux faits avant la récolte, regroupés par type',
  })
  steps: PublicStepDto[];

  static from(lot: PublicLot): PublicLotDto {
    const { cropRotation, brokenDar } = lot;
    return {
      kind: 'CROP',
      ...describe(lot),
      cropCode: cropRotation.crop.code,
      harvestDate: toDay(lot.harvestDate),
      isDarRespected: !brokenDar,
      treatment: toTreatment(brokenDar ?? lastToEnd(lot.works)),
      steps: toSteps(lot),
    };
  }
}

type DescribedLot = {
  lotCode: string;
  qualityGrade: QualityGrade;
  farm: Pick<Farm, 'name' | 'region' | 'type'>;
};

const describe = ({ lotCode, qualityGrade, farm }: DescribedLot) => ({
  lotCode,
  qualityGrade,
  region: farm.region,
  cooperative: farm.type === FarmType.COOPERATIVE ? farm.name : null,
});

const lastToEnd = (works: PublicWork[]) =>
  works
    .filter(({ darEndDate }) => darEndDate)
    .toSorted((a, b) => Number(b.darEndDate) - Number(a.darEndDate))
    .at(0);

function toTreatment(work?: PublicWork): PublicTreatmentDto | null {
  if (!work?.completedAt || !work.darEndDate) return null;
  return {
    treatedOn: toDay(work.completedAt),
    endDate: toDay(work.darEndDate),
  };
}

/** The sowing of an orchard is years old: it says nothing about this harvest. */
function toSteps({ cropRotation, works }: PublicLot): PublicStepDto[] {
  const sowing = toDay(cropRotation.sowingDate);
  const steps: PublicStepDto[] = cropRotation.crop.isPerennial
    ? []
    : [{ type: 'SOWING', count: 1, from: sowing, to: sowing }];
  return [...steps, ...groupSteps(PUBLIC_WORKS, works)].toSorted(oldestFirst);
}

const oldestFirst = (a: StepDto, b: StepDto) => a.from.localeCompare(b.from);

/** The works come the oldest first. */
function groupSteps<T extends string>(
  types: readonly T[],
  works: Pick<Task, 'type' | 'completedAt'>[],
): (StepDto & { type: T })[] {
  return types.flatMap((type) => {
    const days = works.flatMap((work) =>
      work.type === type && work.completedAt ? [toDay(work.completedAt)] : [],
    );
    if (days.length === 0) return [];
    return { type, count: days.length, from: days[0], to: days.at(-1)! };
  });
}

/** What a buyer can see of the life of a herd. */
export const PUBLIC_CARES = [
  'FEEDING',
  'VACCINATION',
  'VET_TREATMENT',
  'VET_VISIT',
] as const;

export type PublicAnimalLot = AnimalLot &
  DescribedLot & {
    herd: Pick<Herd, 'species'>;
    isRespected: boolean;
    treatment: PublicTreatmentDto | null;
    /** Done on the herd before the lot, the oldest first. */
    works: Pick<Task, 'type' | 'completedAt'>[];
  };

export class PublicCareDto extends StepDto {
  @ApiProperty({ enum: PUBLIC_CARES, example: 'VACCINATION' })
  type: (typeof PUBLIC_CARES)[number];
}

/** Eggs or milk. Neither the name of the herd nor that of a disease or a product. */
export class PublicAnimalLotDto extends LotDto {
  @ApiProperty({ enum: ['ANIMAL'] })
  kind: 'ANIMAL';

  @ApiProperty({ enum: ProductionType, enumName: 'ProductionType' })
  type: ProductionType;

  @ApiProperty({ enum: Species, enumName: 'Species' })
  species: Species;

  @ApiProperty({ format: 'date', example: '2026-12-22' })
  firstDay: string;

  @ApiProperty({ format: 'date', example: '2026-12-28' })
  lastDay: string;

  @ApiProperty({
    description: 'Délai d’attente des soins vétérinaires enregistrés',
  })
  isWithdrawalRespected: boolean;

  @ApiProperty({
    type: [PublicCareDto],
    description: 'Vie du troupeau pendant l’année d’avant, par type',
  })
  steps: PublicCareDto[];

  static from(lot: PublicAnimalLot): PublicAnimalLotDto {
    return {
      kind: 'ANIMAL',
      ...describe(lot),
      type: lot.type,
      species: lot.herd.species,
      firstDay: toDay(lot.firstDay),
      lastDay: toDay(lot.lastDay),
      isWithdrawalRespected: lot.isRespected,
      treatment: lot.treatment,
      steps: groupSteps(PUBLIC_CARES, lot.works).toSorted(oldestFirst),
    };
  }
}
