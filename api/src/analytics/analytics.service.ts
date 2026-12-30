import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { seasonOf, today, toDay } from '../parcels/season.js';
import { laborCostOf } from '../tasks/task-rules.js';
import {
  byCrop,
  byParcel,
  costPerHarvestedKg,
  type Entry,
  seasonsOf,
  totalOf,
} from './profitability.js';
import type { OtherCostsDto, ProfitabilityDto } from './profitability.dto.js';

const MONEY_DECIMALS = 2;

const planting = {
  select: {
    id: true,
    sowingDate: true,
    endDate: true,
    crop: { select: { code: true, isPerennial: true } },
  },
} satisfies Prisma.CropRotationDefaultArgs;

type OtherCost = {
  kind: keyof OtherCostsDto;
  season: string;
  cost: Prisma.Decimal;
};

/** Nothing is stored: a price corrected yesterday is right everywhere today. */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async findProfitability(
    farmId: string,
    season = seasonOf(today()),
  ): Promise<ProfitabilityDto> {
    const [works, harvests, movements] = await Promise.all([
      this.findWorks(farmId),
      this.findHarvests(farmId),
      this.findOtherMovements(farmId),
    ]);
    const entries = [...works.onParcels, ...harvests];
    const seasons = seasonsOf(entries);
    const others = [...works.onHerds, ...movements];
    const own = entries.filter((entry) => seasons.get(entry) === season);
    const costOf = (kind: OtherCost['kind']) =>
      others
        .filter((other) => other.season === season && other.kind === kind)
        .reduce((sum, { cost }) => sum.plus(cost), new Prisma.Decimal(0))
        .toNumber();
    return {
      season,
      seasons: [
        ...new Set([
          seasonOf(today()),
          ...seasons.values(),
          ...others.map((other) => other.season),
        ]),
      ]
        .toSorted()
        .toReversed(),
      total: { ...totalOf(own), costPerKg: costPerHarvestedKg(own) },
      parcels: byParcel(own),
      crops: byCrop(own),
      otherCosts: {
        livestock: costOf('livestock'),
        losses: costOf('losses'),
        unassigned: costOf('unassigned'),
      },
    };
  }

  /** The finished ones. What a reopened task had taken came back in stock. */
  private async findWorks(
    farmId: string,
  ): Promise<{ onParcels: Entry[]; onHerds: OtherCost[] }> {
    const tasks = await this.prisma.task.findMany({
      where: { farmId, status: 'COMPLETED' },
      select: {
        parcelId: true,
        completedAt: true,
        laborQuantity: true,
        laborUnitCost: true,
        waterVolumeM3: true,
        cropRotation: planting,
        stockMovements: { select: { type: true, totalCost: true } },
      },
    });
    const onParcels: Entry[] = [];
    const onHerds: OtherCost[] = [];
    for (const { parcelId, completedAt, cropRotation, ...task } of tasks) {
      const date = completedAt!;
      const inputs = netCostOf(task.stockMovements);
      const labor = laborCostOf(task.laborQuantity, task.laborUnitCost);
      if (parcelId) {
        onParcels.push({
          parcelId,
          planting: cropRotation,
          date,
          inputs,
          labor,
          waterM3: task.waterVolumeM3,
        });
      } else {
        const season = seasonOf(toDay(date));
        onHerds.push({ kind: 'livestock', season, cost: inputs.plus(labor) });
      }
    }
    return { onParcels, onHerds };
  }

  private async findHarvests(farmId: string): Promise<Entry[]> {
    const lots = await this.prisma.harvestLot.findMany({
      where: { farmId },
      select: {
        parcelId: true,
        harvestDate: true,
        quantityKg: true,
        estimatedPricePerKg: true,
        actualPricePerKg: true,
        cropRotation: planting,
      },
    });
    return lots.map(({ parcelId, harvestDate, quantityKg, ...lot }) => {
      const price = lot.actualPricePerKg ?? lot.estimatedPricePerKg;
      return {
        parcelId,
        planting: lot.cropRotation,
        date: harvestDate,
        harvest: {
          quantityKg,
          // Rounded like the value written on the lot, so that the sums agree.
          value:
            price?.times(quantityKg).toDecimalPlaces(MONEY_DECIMALS) ?? null,
          isEstimated: lot.actualPricePerKg === null,
        },
      };
    });
  }

  /** What left the stock without a task: nobody knows for which parcel. */
  private async findOtherMovements(farmId: string): Promise<OtherCost[]> {
    const movements = await this.prisma.stockMovement.findMany({
      where: {
        inputItem: { farmId },
        taskId: null,
        reason: { in: ['USE', 'LOSS', 'COUNT'] },
      },
      select: { type: true, reason: true, date: true, totalCost: true },
    });
    return movements.map((movement) => ({
      kind: movement.reason === 'USE' ? 'unassigned' : 'losses',
      season: seasonOf(toDay(movement.date)),
      cost: netCostOf([movement]),
    }));
  }
}

type Movement = { type: 'IN' | 'OUT'; totalCost: Prisma.Decimal };

/** What was taken, less what came back. */
const netCostOf = (movements: Movement[]): Prisma.Decimal =>
  movements.reduce(
    (sum, { type, totalCost }) =>
      type === 'OUT' ? sum.plus(totalCost) : sum.minus(totalCost),
    new Prisma.Decimal(0),
  );
