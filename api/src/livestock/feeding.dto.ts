import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsNumber,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  type InputItem,
  InputUnit,
  type Prisma,
} from '../generated/prisma/client.js';
import { toDay } from '../parcels/season.js';

const MAX_LINES = 20;

export type HerdFeeding = {
  ration: {
    item: InputItem;
    quantityPerDay: Prisma.Decimal;
    daysLeft: number | null;
  }[];
  fedUntil: Date | null;
  /** The latest first. */
  distributions: {
    taskId: string;
    title: string;
    date: Date;
    durationDays: number | null;
    inputs: {
      quantity: Prisma.Decimal;
      inputItem: Pick<InputItem, 'name' | 'unit'>;
    }[];
    cost: Prisma.Decimal;
  }[];
  monthCost: Prisma.Decimal;
};

export class SaveRationLineDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Article de la catégorie Aliments du bétail',
  })
  @IsUUID()
  itemId: string;

  @ApiProperty({
    example: 65,
    description: 'Pour tout le troupeau, dans l’unité de l’article',
  })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000)
  quantityPerDay: number;
}

export class SaveRationDto {
  @ApiProperty({
    type: [SaveRationLineDto],
    description: 'Remplace la ration. Vide pour la retirer',
  })
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ArrayUnique((line?: SaveRationLineDto) => line?.itemId)
  @ValidateNested({ each: true })
  @Type(() => SaveRationLineDto)
  lines: SaveRationLineDto[];
}

export class RationLineDto extends SaveRationLineDto {
  @ApiProperty({ example: 'Aliment pondeuses' })
  name: string;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;

  @ApiProperty({ example: 420, description: 'Quantité en stock' })
  inStock: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 6,
    description:
      'Jours que dure le stock, pour tous les troupeaux qui mangent cet aliment. Vide si aucun n’a d’animaux',
  })
  daysLeft: number | null;

  @ApiProperty({ description: 'Il ne peut plus être distribué' })
  isArchived: boolean;
}

export class DistributionInputDto {
  @ApiProperty({ example: 'Aliment pondeuses' })
  name: string;

  @ApiProperty({ enum: InputUnit, enumName: 'InputUnit' })
  unit: InputUnit;

  @ApiProperty({ example: 65 })
  quantity: number;
}

export class DistributionDto {
  @ApiProperty({ format: 'uuid', description: 'Intervention terminée' })
  taskId: string;

  @ApiProperty({ example: 'Aliment de la semaine' })
  title: string;

  @ApiProperty({ format: 'date' })
  date: string;

  @ApiProperty({ example: 7, description: 'Jours que dure l’aliment' })
  days: number;

  @ApiProperty({ type: [DistributionInputDto] })
  inputs: DistributionInputDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Aliments et main-d’œuvre. Réservé au gérant',
  })
  cost: number | null;
}

export class HerdFeedingDto {
  @ApiProperty({ type: [RationLineDto], description: 'Vide sans ration' })
  ration: RationLineDto[];

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Dernier jour qui a son aliment',
  })
  fedUntil: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Coût de la ration pour un jour, au prix moyen du stock. Réservé au gérant',
  })
  dailyCost: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Aliments distribués en 30 jours. Réservé au gérant',
  })
  monthCost: number | null;

  @ApiProperty({
    type: [DistributionDto],
    description: 'Les 200 dernières, de la plus récente à la plus ancienne',
  })
  distributions: DistributionDto[];

  static from(feeding: HerdFeeding, withCosts: boolean): HerdFeedingDto {
    const { ration, distributions, monthCost } = feeding;
    return {
      ration: ration.map(({ item, quantityPerDay, daysLeft }) => ({
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        quantityPerDay: quantityPerDay.toNumber(),
        inStock: item.quantityInStock.toNumber(),
        daysLeft,
        isArchived: item.isArchived,
      })),
      fedUntil: feeding.fedUntil && toDay(feeding.fedUntil),
      dailyCost:
        withCosts && ration.length > 0
          ? ration
              .map(({ item, quantityPerDay }) =>
                quantityPerDay.times(item.unitCost),
              )
              .reduce((sum, cost) => sum.plus(cost))
              .toDecimalPlaces(2)
              .toNumber()
          : null,
      monthCost: withCosts ? monthCost.toNumber() : null,
      distributions: distributions.map((one) => ({
        taskId: one.taskId,
        title: one.title,
        date: toDay(one.date),
        days: one.durationDays ?? 1,
        inputs: one.inputs.map(({ inputItem, quantity }) => ({
          name: inputItem.name,
          unit: inputItem.unit,
          quantity: quantity.toNumber(),
        })),
        cost: withCosts ? one.cost.toNumber() : null,
      })),
    };
  }
}
