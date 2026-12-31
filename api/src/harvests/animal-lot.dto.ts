import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  type AnimalLot,
  type Herd,
  ProductionType,
  QualityGrade,
} from '../generated/prisma/client.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { seasonOf, toDay } from '../parcels/season.js';

const MONEY_DECIMALS = 2;

/** An egg is sold for a few centimes more or less: three decimals are needed. */
const UNIT_PRICE_DECIMALS = 3;

const PricePerUnit = (description: string) => (target: object, key: string) => {
  ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 1.25,
    description: `${description}, en dirhams par œuf ou par litre. Réservé au gérant`,
  })(target, key);
  IsOptional()(target, key);
  IsNumber({ maxDecimalPlaces: UNIT_PRICE_DECIMALS })(target, key);
  Min(0)(target, key);
  Max(10_000)(target, key);
};

export class SaveAnimalLotDto {
  @ApiProperty({ format: 'date', example: '2026-12-22' })
  @IsPastDay()
  firstDay: string;

  @ApiProperty({
    format: 'date',
    example: '2026-12-28',
    description: 'Le même jour, ou au plus un mois après',
  })
  @IsPastDay()
  lastDay: string;

  @ApiProperty({ example: 1800, description: 'Œufs ou litres' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000)
  quantity: number;

  @ApiProperty({ enum: QualityGrade, enumName: 'QualityGrade' })
  @IsEnum(QualityGrade)
  qualityGrade: QualityGrade;

  @PricePerUnit('Prix de vente estimé')
  estimatedPricePerUnit?: number | null;

  @PricePerUnit('Prix de vente réel, une fois le lot vendu')
  actualPricePerUnit?: number | null;
}

export class AnimalLotsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Seulement ceux de ce troupeau',
  })
  @IsOptional()
  @IsUUID()
  herdId?: string;
}

/** A care whose withdrawal period covers a lot. */
export class LotWithdrawalDto {
  @ApiProperty({ format: 'uuid', description: 'Intervention du soin' })
  taskId: string;

  @ApiProperty({ example: 'Contre la mammite' })
  title: string;

  @ApiProperty({ format: 'date', example: '2026-12-20' })
  treatedOn: string;

  @ApiProperty({
    format: 'date',
    example: '2026-12-27',
    description: 'Premier jour où la vente est de nouveau possible',
  })
  endDate: string;
}

export type AnimalLotDetail = AnimalLot & {
  herd: Herd;
  /** Recorded after the lot, although it was given before. */
  brokenWithdrawal: LotWithdrawalDto | null;
};

export class AnimalLotDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'ARDI-7K4M-9QXT', description: 'Unique' })
  lotCode: string;

  @ApiProperty({ format: 'uuid' })
  herdId: string;

  @ApiProperty({ enum: ProductionType, enumName: 'ProductionType' })
  type: ProductionType;

  @ApiProperty({
    example: '2026-2027',
    description: 'Campagne du dernier jour, de septembre à août',
  })
  season: string;

  @ApiProperty({ format: 'date', example: '2026-12-22' })
  firstDay: string;

  @ApiProperty({ format: 'date', example: '2026-12-28' })
  lastDay: string;

  @ApiProperty({ example: 1800, description: 'Œufs ou litres' })
  quantity: number;

  @ApiProperty({ enum: QualityGrade, enumName: 'QualityGrade' })
  qualityGrade: QualityGrade;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  estimatedPricePerUnit: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  actualPricePerUnit: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Au prix réel, ou estimé tant que le lot n’est pas vendu. Réservé au gérant',
  })
  value: number | null;

  @ApiProperty({
    type: LotWithdrawalDto,
    nullable: true,
    description:
      'Soin enregistré après le lot, dont le délai d’attente n’était pas terminé',
  })
  brokenWithdrawal: LotWithdrawalDto | null;

  static from(lot: AnimalLotDetail, withPrices: boolean): AnimalLotDto {
    const { id, lotCode, herdId, type, qualityGrade, brokenWithdrawal } = lot;
    const { quantity, estimatedPricePerUnit, actualPricePerUnit } = lot;
    const price = actualPricePerUnit ?? estimatedPricePerUnit;
    const show = (amount: typeof price | undefined) =>
      withPrices ? (amount?.toNumber() ?? null) : null;
    return {
      id,
      lotCode,
      herdId,
      type,
      season: seasonOf(toDay(lot.lastDay)),
      firstDay: toDay(lot.firstDay),
      lastDay: toDay(lot.lastDay),
      quantity: quantity.toNumber(),
      qualityGrade,
      estimatedPricePerUnit: show(estimatedPricePerUnit),
      actualPricePerUnit: show(actualPricePerUnit),
      value: show(price?.times(quantity).toDecimalPlaces(MONEY_DECIMALS)),
      brokenWithdrawal,
    };
  }
}
