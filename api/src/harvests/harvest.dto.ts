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
  type Crop,
  type CropRotation,
  type HarvestLot,
  QualityGrade,
  type Task,
} from '../generated/prisma/client.js';
import { DarDto } from '../parcels/dar.dto.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { seasonOf, toDay } from '../parcels/season.js';

const MONEY_DECIMALS = 2;

const PricePerKg = (description: string) => (target: object, key: string) => {
  ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 3.2,
    description: `${description}, en dirhams par kilo. Réservé au gérant`,
  })(target, key);
  IsOptional()(target, key);
  IsNumber({ maxDecimalPlaces: MONEY_DECIMALS })(target, key);
  Min(0)(target, key);
  Max(100_000)(target, key);
};

export class SaveHarvestDto {
  @ApiProperty({ format: 'date', example: '2026-12-28' })
  @IsPastDay()
  harvestDate: string;

  @ApiProperty({ example: 1250 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000_000)
  quantityKg: number;

  @ApiProperty({ enum: QualityGrade, enumName: 'QualityGrade' })
  @IsEnum(QualityGrade)
  qualityGrade: QualityGrade;

  @PricePerKg('Prix de vente estimé')
  estimatedPricePerKg?: number | null;

  @PricePerKg('Prix de vente réel, une fois le lot vendu')
  actualPricePerKg?: number | null;
}

export class HarvestsQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Seulement ceux de cette parcelle',
  })
  @IsOptional()
  @IsUUID()
  parcelId?: string;
}

export type LotWithCrop = HarvestLot & {
  cropRotation: CropRotation & { crop: Crop };
  /** Recorded after the lot, although it was done before the harvest. */
  brokenDar?: Task;
};

export class HarvestLotDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'ARDI-7K4M-9QXT', description: 'Unique' })
  lotCode: string;

  @ApiProperty({ format: 'uuid' })
  parcelId: string;

  @ApiProperty({ example: 'SOFT_WHEAT' })
  cropCode: string;

  @ApiProperty({
    example: '2026-2027',
    description: 'Campagne de la récolte, de septembre à août',
  })
  season: string;

  @ApiProperty({ format: 'date', example: '2026-12-28' })
  harvestDate: string;

  @ApiProperty({ example: 1250 })
  quantityKg: number;

  @ApiProperty({ enum: QualityGrade, enumName: 'QualityGrade' })
  qualityGrade: QualityGrade;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  estimatedPricePerKg: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  actualPricePerKg: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Au prix réel, ou estimé tant que le lot n’est pas vendu. Réservé au gérant',
  })
  value: number | null;

  @ApiProperty({
    type: DarDto,
    nullable: true,
    description:
      'Traitement enregistré après le lot, dont le délai avant récolte n’était pas terminé',
  })
  brokenDar: DarDto | null;

  static from(lot: LotWithCrop, withPrices: boolean): HarvestLotDto {
    const { id, lotCode, parcelId, cropRotation, qualityGrade } = lot;
    const { quantityKg, estimatedPricePerKg, actualPricePerKg } = lot;
    const price = actualPricePerKg ?? estimatedPricePerKg;
    const show = (amount: typeof price | undefined) =>
      withPrices ? (amount?.toNumber() ?? null) : null;
    return {
      id,
      lotCode,
      parcelId,
      cropCode: cropRotation.crop.code,
      // An orchard keeps the season of its planting: only the harvest gives the year.
      season: seasonOf(toDay(lot.harvestDate)),
      harvestDate: toDay(lot.harvestDate),
      quantityKg: quantityKg.toNumber(),
      qualityGrade,
      estimatedPricePerKg: show(estimatedPricePerKg),
      actualPricePerKg: show(actualPricePerKg),
      value: show(price?.times(quantityKg).toDecimalPlaces(MONEY_DECIMALS)),
      brokenDar: DarDto.from(lot.brokenDar),
    };
  }
}
