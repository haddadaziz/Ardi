import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import type {
  HerdProduct,
  HerdTotals,
  LivestockTotals,
} from './herd-profitability.js';
import type {
  CropTotals,
  ParcelTotals,
  Totals,
  UnpricedWork,
} from './profitability.js';

const SEASON = {
  example: '2026-2027',
  description: 'Campagne, de septembre à août',
};

export class ProfitabilityQueryDto {
  @ApiPropertyOptional({
    ...SEASON,
    description: 'La campagne en cours si elle est absente',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{4}$/)
  season?: string;
}

/** Everything is in dirhams, unless the name tells another unit. */
export class TotalsDto implements Totals {
  @ApiProperty({
    example: 18340,
    description: 'Lots au prix de vente, ou au prix estimé avant la vente',
  })
  revenue: number;

  @ApiProperty({
    example: 9225,
    description: 'Part des recettes qui vient de prix estimés',
  })
  estimatedRevenue: number;

  @ApiProperty({
    example: 1120,
    description:
      'Part des recettes mise en stock pour nourrir les troupeaux, qui la paient quand elle est distribuée',
  })
  stockedRevenue: number;

  @ApiProperty({ example: 1035, description: 'Au prix de sortie du stock' })
  inputCost: number;

  @ApiProperty({ example: 1130, description: 'Main-d’œuvre' })
  laborCost: number;

  @ApiProperty({
    example: 16175,
    description: 'Recettes − (intrants + main-d’œuvre)',
  })
  margin: number;

  @ApiProperty({ example: 6200 })
  harvestedKg: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0.35,
    description: 'Coût de revient au kilo, vide avant la première récolte',
  })
  costPerKg: number | null;

  @ApiProperty({ example: 335, description: 'Eau des irrigations, en m³' })
  waterM3: number;

  @ApiProperty({
    example: 0,
    description: 'Lots sans aucun prix, absents des recettes',
  })
  unpricedLots: number;
}

export class ParcelTotalsDto extends TotalsDto implements ParcelTotals {
  @ApiProperty({ format: 'uuid' })
  parcelId: string;

  @ApiProperty({ type: [String], example: ['TOMATO'] })
  cropCodes: string[];
}

export class CropTotalsDto extends TotalsDto implements CropTotals {
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'TOMATO',
    description: 'Vide pour les travaux faits sur une parcelle nue',
  })
  cropCode: string | null;

  @ApiProperty({ type: [String], format: 'uuid' })
  parcelIds: string[];
}

/** Each amount counts on its own day. */
export class LivestockTotalsDto implements LivestockTotals {
  @ApiProperty({
    example: 24600,
    description: 'Animaux vendus ou abattus, lots d’œufs et de lait',
  })
  revenue: number;

  @ApiProperty({
    example: 2250,
    description: 'Part des recettes qui vient de prix estimés',
  })
  estimatedRevenue: number;

  @ApiProperty({
    example: 450,
    description:
      'Part des recettes qui vient du fumier gardé pour les parcelles, qui la paient quand il est épandu',
  })
  stockedRevenue: number;

  @ApiProperty({ example: 9000, description: 'Animaux achetés' })
  purchaseCost: number;

  @ApiProperty({ example: 6400, description: 'Au prix de sortie du stock' })
  feedCost: number;

  @ApiProperty({
    example: 480,
    description: 'Produits vétérinaires et autres intrants',
  })
  careCost: number;

  @ApiProperty({ example: 1500, description: 'Main-d’œuvre' })
  laborCost: number;

  @ApiProperty({ example: 7220, description: 'Recettes − coûts' })
  margin: number;

  @ApiProperty({
    example: 0,
    description: 'Lots sans aucun prix, absents des recettes',
  })
  unpricedLots: number;

  @ApiProperty({
    example: 1,
    description: 'Achats et ventes sans prix, absents de la marge',
  })
  unpricedMovements: number;
}

export class HerdTotalsDto extends LivestockTotalsDto implements HerdTotals {
  @ApiProperty({ format: 'uuid' })
  herdId: string;

  @ApiProperty({
    enum: ['MILK', 'EGG', 'MEAT'],
    description: 'Litres, œufs non cassés, ou kilos de poids vif',
  })
  product: HerdProduct;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 4200,
    description:
      'Donné pendant la campagne. Pour la viande : animaux vendus ou abattus, et volailles encore présentes. Vide s’il manque une pesée',
  })
  quantity: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1.05,
    description:
      'Coût de revient du litre, de l’œuf ou du kilo vif. Celui du litre ne compte pas l’achat des animaux',
  })
  costPerUnit: number | null;
}

export class OtherCostsDto {
  @ApiProperty({
    example: 216,
    description: 'Pertes de stock et écarts d’inventaire',
  })
  losses: number;

  @ApiProperty({
    example: 0,
    description: 'Sorties de stock notées sans intervention',
  })
  unassigned: number;
}

export class UnpricedWorkDto implements UnpricedWork {
  @ApiProperty({ format: 'uuid' })
  taskId: string;

  @ApiProperty({ example: 'Désherbage' })
  title: string;

  @ApiProperty({ format: 'date' })
  date: string;
}

export class ProfitabilityDto {
  @ApiProperty(SEASON)
  season: string;

  @ApiProperty({
    type: [String],
    example: ['2026-2027', '2025-2026'],
    description:
      'Campagnes à consulter, de la plus récente à la plus ancienne. Celle en cours y est toujours',
  })
  seasons: string[];

  @ApiProperty({
    type: TotalsDto,
    description:
      'Toutes les cultures. Le coût au kilo ne compte que celles déjà récoltées',
  })
  total: TotalsDto;

  @ApiProperty({
    type: [ParcelTotalsDto],
    description: 'La meilleure marge d’abord',
  })
  parcels: ParcelTotalsDto[];

  @ApiProperty({
    type: [CropTotalsDto],
    description: 'La meilleure marge d’abord',
  })
  crops: CropTotalsDto[];

  @ApiProperty({
    type: LivestockTotalsDto,
    description: 'Tout l’élevage, en plus des cultures',
  })
  livestock: LivestockTotalsDto;

  @ApiProperty({
    type: [HerdTotalsDto],
    description: 'La meilleure marge d’abord',
  })
  herds: HerdTotalsDto[];

  @ApiProperty({
    type: [UnpricedWorkDto],
    description: 'Interventions dont la main-d’œuvre n’a pas de prix',
  })
  unpricedWorks: UnpricedWorkDto[];

  @ApiProperty({
    type: OtherCostsDto,
    description: 'Dépenses qui ne sont dans aucune marge',
  })
  otherCosts: OtherCostsDto;
}
