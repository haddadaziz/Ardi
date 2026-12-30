import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import type { CropTotals, ParcelTotals, Totals } from './profitability.js';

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

export class OtherCostsDto {
  @ApiProperty({
    example: 7300,
    description: 'Interventions sur les troupeaux : intrants et main-d’œuvre',
  })
  livestock: number;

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
    type: OtherCostsDto,
    description: 'Dépenses qui ne sont dans aucune marge',
  })
  otherCosts: OtherCostsDto;
}
