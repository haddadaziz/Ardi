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
  InputUnit,
  type Crop,
  type CropRotation,
  type HarvestLot,
  type InputItem,
  QualityGrade,
  type StockMovement,
  type Task,
} from '../generated/prisma/client.js';
import { ProductEntryDto } from '../stock/stock.dto.js';
import { DarDto } from '../parcels/dar.dto.js';
import { IsPastDay } from '../parcels/season.dto.js';
import { seasonOf, toDay } from '../parcels/season.js';
import { valueOf } from './lot-value.js';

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

/** A part of a lot kept to feed the herds. */
export class StockHarvestDto extends ProductEntryDto {
  @ApiProperty({ example: 800, description: 'Kilos pris dans le lot' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000)
  quantityKg: number;

  @ApiPropertyOptional({
    example: 40,
    description:
      'Ce que l’article reçoit, dans son unité. Seulement s’il n’est pas compté en kilos',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000)
  itemQuantity?: number;

  @PricePerKg('Valeur dans le stock, le coût de revient si elle est absente')
  costPerKg?: number | null;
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
  /** The first one first. */
  stockEntries: (StockMovement & {
    inputItem: Pick<InputItem, 'id' | 'name' | 'unit'>;
  })[];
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
      'Au prix réel, ou estimé tant que le lot n’est pas vendu, plus la valeur de ce qui est mis en stock. Réservé au gérant',
  })
  value: number | null;

  @ApiProperty({ example: 800, description: 'Kilos gardés comme aliment' })
  stockedKg: number;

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
    const { sale, stockedKg, stockedValue } = valueOf(lot);
    const show = (amount: typeof sale | undefined) =>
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
      value: show(sale?.plus(stockedValue)),
      stockedKg: stockedKg.toNumber(),
      brokenDar: DarDto.from(lot.brokenDar),
    };
  }
}

export type LotDetail = {
  lot: LotWithCrop;
  /** Empty when the crop has no cost yet. */
  costPerKg: number | null;
};

export class LotStockEntryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'date', example: '2026-12-29' })
  date: string;

  @ApiProperty({ example: 800, description: 'Kilos pris dans le lot' })
  quantityKg: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Réservé au gérant',
  })
  value: number | null;

  @ApiProperty({ format: 'uuid' })
  itemId: string;

  @ApiProperty({ example: 'Orge de la ferme' })
  itemName: string;

  @ApiProperty({ example: 40, description: 'Dans l’unité de l’article' })
  itemQuantity: number;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;
}

export class HarvestLotDetailDto extends HarvestLotDto {
  @ApiProperty({
    type: [LotStockEntryDto],
    description: 'Ce qui a été gardé comme aliment, dans l’ordre',
  })
  stockEntries: LotStockEntryDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1.4,
    description:
      'Coût de revient au kilo de la culture à ce jour. Réservé au gérant',
  })
  costPerKg: number | null;

  static fromDetail(
    { lot, costPerKg }: LotDetail,
    withPrices: boolean,
  ): HarvestLotDetailDto {
    const { ...summary } = HarvestLotDto.from(lot, withPrices);
    return {
      ...summary,
      stockEntries: lot.stockEntries.map((entry) => ({
        id: entry.id,
        date: toDay(entry.date),
        // The database wants them on every entry that comes from a lot.
        quantityKg: entry.harvestKg!.toNumber(),
        value: withPrices ? entry.totalCost.toNumber() : null,
        itemId: entry.inputItem.id,
        itemName: entry.inputItem.name,
        itemQuantity: entry.quantity.toNumber(),
        unit: entry.inputItem.unit,
      })),
      costPerKg: withPrices ? costPerKg : null,
    };
  }
}
