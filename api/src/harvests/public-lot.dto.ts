import { ApiProperty } from '@nestjs/swagger';
import { REGIONS } from '../farms/regions.js';
import {
  type Farm,
  FarmType,
  QualityGrade,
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

export class PublicStepDto {
  @ApiProperty({ enum: STEPS, example: 'IRRIGATION' })
  type: (typeof STEPS)[number];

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
export class PublicLotDto {
  @ApiProperty({ example: 'ARDI-7K4M-9QXT' })
  lotCode: string;

  @ApiProperty({ example: 'TOMATO' })
  cropCode: string;

  @ApiProperty({ format: 'date', example: '2026-12-28' })
  harvestDate: string;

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
    description: 'Délai avant récolte (DAR) des traitements enregistrés',
  })
  isDarRespected: boolean;

  @ApiProperty({
    type: PublicTreatmentDto,
    nullable: true,
    description: 'Le traitement dont le délai a fini le plus tard',
  })
  treatment: PublicTreatmentDto | null;

  @ApiProperty({
    type: [PublicStepDto],
    description: 'Travaux faits avant la récolte, regroupés par type',
  })
  steps: PublicStepDto[];

  static from(lot: PublicLot): PublicLotDto {
    const { farm, cropRotation, brokenDar } = lot;
    return {
      lotCode: lot.lotCode,
      cropCode: cropRotation.crop.code,
      harvestDate: toDay(lot.harvestDate),
      qualityGrade: lot.qualityGrade,
      region: farm.region,
      cooperative: farm.type === FarmType.COOPERATIVE ? farm.name : null,
      isDarRespected: !brokenDar,
      treatment: toTreatment(brokenDar ?? lastToEnd(lot.works)),
      steps: toSteps(lot),
    };
  }
}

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
  for (const type of PUBLIC_WORKS) {
    const days = works.flatMap((work) =>
      work.type === type && work.completedAt ? [toDay(work.completedAt)] : [],
    );
    if (days.length === 0) continue;
    steps.push({ type, count: days.length, from: days[0], to: days.at(-1)! });
  }
  return steps.toSorted((a, b) => a.from.localeCompare(b.from));
}
