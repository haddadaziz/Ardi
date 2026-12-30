import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import {
  type Animal,
  type AnimalDisease,
  type HerdMovement,
  HerdMovementType,
  SeverityLevel,
  type Task,
} from '../generated/prisma/client.js';
import { IssueDto, SaveIssueDto } from '../parcels/issue.dto.js';
import { toDay } from '../parcels/season.js';
import type { Mortality } from './mortality.js';
import { type AnimalProduct, type Care, PRODUCTS } from './withdrawal.js';

export type HerdWithdrawal = {
  product: AnimalProduct;
  /** The one that ends last. */
  care: Care;
  endDate: Date;
  /** Empty for a batch: all of it waits. */
  animals: (Pick<Animal, 'id' | 'tagNumber'> & { endDate: Date; care: Care })[];
};

export type HerdHealth = {
  herdId: string;
  withdrawals: HerdWithdrawal[];
  mortality: Mortality | null;
  sick: AnimalDisease[];
  nextCare: Pick<Task, 'id' | 'title' | 'scheduledDate'> | null;
};

export type BrokenExit = Pick<
  HerdMovement,
  'id' | 'type' | 'date' | 'quantity'
> & { animalTag: string | null; care: Care; endDate: Date };

export type DiseaseWithAuthor = AnimalDisease & {
  animal: Pick<Animal, 'tagNumber'> | null;
  reportedBy: { fullName: string } | null;
};

export type HerdHealthDetail = HerdHealth & {
  diseases: DiseaseWithAuthor[];
  brokenExits: BrokenExit[];
};

export class SaveDiseaseDto extends OmitType(SaveIssueDto, ['kind']) {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Pour un suivi animal par animal. Vide si tout le troupeau est touché. Ne change plus ensuite',
  })
  @IsOptional()
  @IsUUID()
  animalId?: string | null;
}

export class CareSummaryDto {
  @ApiProperty({ format: 'uuid' })
  taskId: string;

  @ApiProperty({ example: 'Antibiotique contre la mammite' })
  title: string;

  @ApiProperty({ format: 'date' })
  treatedOn: string;

  static from({ id, title, treatedOn }: Care): CareSummaryDto {
    return { taskId: id, title, treatedOn: toDay(treatedOn) };
  }
}

export class WithheldAnimalDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'MA 0412' })
  tagNumber: string;

  @ApiProperty({ format: 'date' })
  endDate: string;

  @ApiProperty({ type: CareSummaryDto, description: 'Son soin en cause' })
  care: CareSummaryDto;
}

export class HerdWithdrawalDto {
  @ApiProperty({ enum: PRODUCTS })
  product: AnimalProduct;

  @ApiProperty({
    format: 'date',
    description: 'Premier jour où la vente est de nouveau possible',
  })
  endDate: string;

  @ApiProperty({ type: CareSummaryDto, description: 'Le soin en cause' })
  care: CareSummaryDto;

  @ApiProperty({
    type: [WithheldAnimalDto],
    description: 'Vide pour un lot : tous ses animaux attendent',
  })
  animals: WithheldAnimalDto[];

  static from(withdrawal: HerdWithdrawal): HerdWithdrawalDto {
    const { product, endDate, care, animals } = withdrawal;
    return {
      product,
      endDate: toDay(endDate),
      care: CareSummaryDto.from(care),
      animals: animals.map(({ id, tagNumber, endDate, care }) => ({
        id,
        tagNumber,
        endDate: toDay(endDate),
        care: CareSummaryDto.from(care),
      })),
    };
  }
}

export class MortalityDto {
  @ApiProperty({ example: 14, description: 'Morts des sept derniers jours' })
  deaths: number;

  @ApiProperty({ example: 0.035, description: 'Part des animaux présents' })
  rate: number;
}

export class NextCareDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Rappel Newcastle' })
  title: string;

  @ApiProperty({ format: 'date' })
  scheduledDate: string;
}

export class HerdHealthDto {
  @ApiProperty({ format: 'uuid' })
  herdId: string;

  @ApiProperty({
    type: [HerdWithdrawalDto],
    description: 'Délais d’attente en cours, un par produit',
  })
  withdrawals: HerdWithdrawalDto[];

  @ApiProperty({
    type: MortalityDto,
    nullable: true,
    description: 'Vide si la mortalité n’est pas anormale',
  })
  mortality: MortalityDto | null;

  @ApiProperty({
    type: [String],
    description: 'Maladies en cours, la plus grave en premier',
  })
  sick: string[];

  @ApiProperty({ type: NextCareDto, nullable: true })
  nextCare: NextCareDto | null;

  static from(health: HerdHealth): HerdHealthDto {
    const { herdId, withdrawals, mortality, sick, nextCare } = health;
    const severities = Object.values(SeverityLevel);
    const names = sick
      .toSorted(
        (a, b) =>
          severities.indexOf(b.severity) - severities.indexOf(a.severity),
      )
      .map(({ name }) => name);
    return {
      herdId,
      withdrawals: withdrawals.map((one) => HerdWithdrawalDto.from(one)),
      mortality,
      sick: [...new Set(names)],
      nextCare: nextCare && {
        id: nextCare.id,
        title: nextCare.title,
        scheduledDate: toDay(nextCare.scheduledDate),
      },
    };
  }
}

export class DiseaseDto extends OmitType(IssueDto, ['kind']) {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  animalId: string | null;

  @ApiProperty({ type: String, nullable: true })
  animalTag: string | null;

  static fromDisease(disease: DiseaseWithAuthor): DiseaseDto {
    const { id, name, severity, observedOn, resolvedOn, notes } = disease;
    return {
      id,
      name,
      severity,
      observedOn: toDay(observedOn),
      resolvedOn: resolvedOn && toDay(resolvedOn),
      notes,
      reportedBy: disease.reportedBy?.fullName ?? null,
      animalId: disease.animalId,
      animalTag: disease.animal?.tagNumber ?? null,
    };
  }
}

export class BrokenExitDto extends PickType(HerdWithdrawalDto, [
  'care',
  'endDate',
]) {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: HerdMovementType, enumName: 'HerdMovementType' })
  type: HerdMovementType;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty()
  quantity: number;

  @ApiProperty({ type: String, nullable: true })
  animalTag: string | null;

  static from(exit: BrokenExit): BrokenExitDto {
    const { id, type, date, quantity, animalTag, care, endDate } = exit;
    return {
      id,
      type,
      date: toDay(date),
      quantity,
      animalTag,
      care: CareSummaryDto.from(care),
      endDate: toDay(endDate),
    };
  }
}

export class HerdHealthDetailDto extends HerdHealthDto {
  @ApiProperty({
    type: [DiseaseDto],
    description: 'Celles en cours d’abord, puis les plus récentes',
  })
  diseases: DiseaseDto[];

  @ApiProperty({
    type: [BrokenExitDto],
    description:
      'Ventes et abattages faits pendant le délai d’attente d’un soin enregistré en retard',
  })
  brokenExits: BrokenExitDto[];

  static fromDetail(detail: HerdHealthDetail): HerdHealthDetailDto {
    const { ...summary } = HerdHealthDto.from(detail);
    return {
      ...summary,
      diseases: detail.diseases.map((one) => DiseaseDto.fromDisease(one)),
      brokenExits: detail.brokenExits.map((one) => BrokenExitDto.from(one)),
    };
  }
}
