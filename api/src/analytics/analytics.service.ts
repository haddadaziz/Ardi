import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { type HarvestLot, Prisma } from '../generated/prisma/client.js';
import { seasonOf, today, toDay } from '../parcels/season.js';
import { valueOf } from '../harvests/lot-value.js';
import { laborCostOf } from '../tasks/task-rules.js';
import {
  type HerdEntry,
  type HerdTotals,
  livestockTotalOf,
  unitCostOf,
} from './herd-profitability.js';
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
    const [works, harvests, trades, manure, lots, movements] =
      await Promise.all([
        findWorks(this.prisma, { farmId }),
        findHarvests(this.prisma, { farmId }),
        this.findTrades(farmId),
        this.findManure(farmId),
        this.findAnimalLots(farmId),
        this.findOtherMovements(farmId),
      ]);
    const entries = [...works.onParcels, ...harvests];
    const seasons = seasonsOf(entries);
    const herdEntries = [...works.onHerds, ...trades, ...manure, ...lots];
    const ownHerds = herdEntries.filter(
      ({ date }) => seasonOf(toDay(date)) === season,
    );
    const own = entries.filter((entry) => seasons.get(entry) === season);
    const costOf = (kind: OtherCost['kind']) =>
      movements
        .filter((other) => other.season === season && other.kind === kind)
        .reduce((sum, { cost }) => sum.plus(cost), new Prisma.Decimal(0))
        .toNumber();
    return {
      season,
      seasons: [
        ...new Set([
          seasonOf(today()),
          ...seasons.values(),
          ...herdEntries.map(({ date }) => seasonOf(toDay(date))),
          ...movements.map((other) => other.season),
        ]),
      ]
        .toSorted()
        .toReversed(),
      total: { ...totalOf(own), costPerKg: costPerHarvestedKg(own) },
      parcels: byParcel(own),
      crops: byCrop(own),
      livestock: livestockTotalOf(ownHerds),
      herds: await this.compareHerds(farmId, season, ownHerds),
      unpricedWorks: [...own, ...ownHerds]
        .flatMap(({ unpricedWork }) => unpricedWork ?? [])
        .toSorted((a, b) => b.date.localeCompare(a.date)),
      otherCosts: {
        losses: costOf('losses'),
        unassigned: costOf('unassigned'),
      },
    };
  }

  /** What a kilo of this crop cost until now, in the farming year of the lot. */
  async findCostPerKg(
    client: Prisma.TransactionClient,
    { id, farmId, cropRotationId }: HarvestLot,
  ): Promise<number | null> {
    const { onParcels } = await findWorks(client, { farmId, cropRotationId });
    const harvests = await findHarvests(client, { farmId, cropRotationId });
    const entries = [...onParcels, ...harvests];
    const seasons = seasonsOf(entries);
    const own = harvests.find(({ harvest }) => harvest?.lotId === id);
    const season = own && seasons.get(own);
    return totalOf(entries.filter((entry) => seasons.get(entry) === season))
      .costPerKg;
  }

  /** The animals bought, sold and slaughtered. One eaten at home has no price to give. */
  private async findTrades(farmId: string): Promise<HerdEntry[]> {
    const movements = await this.prisma.herdMovement.findMany({
      where: {
        herd: { farmId },
        type: { in: ['PURCHASE', 'SALE', 'SLAUGHTER'] },
      },
      select: { herdId: true, type: true, date: true, amount: true },
    });
    return movements.map(({ herdId, type, date, amount }) => ({
      herdId,
      date,
      ...(amount &&
        (type === 'PURCHASE' ? { purchase: amount } : { revenue: amount })),
      unpriced: !amount && type !== 'SLAUGHTER' ? 'MOVEMENT' : undefined,
    }));
  }

  /** The one that received a value: the parcels pay it when it is spread. */
  private async findManure(farmId: string): Promise<HerdEntry[]> {
    const movements = await this.prisma.stockMovement.findMany({
      where: { inputItem: { farmId }, reason: 'MANURE', totalCost: { gt: 0 } },
      select: { herdId: true, date: true, totalCost: true },
    });
    return movements.map(({ herdId, date, totalCost }) => ({
      // The database wants a herd for this reason.
      herdId: herdId!,
      date,
      stocked: totalCost,
    }));
  }

  private async findAnimalLots(farmId: string): Promise<HerdEntry[]> {
    const lots = await this.prisma.animalLot.findMany({ where: { farmId } });
    return lots.map(({ herdId, lastDay, quantity, ...lot }) => {
      const price = lot.actualPricePerUnit ?? lot.estimatedPricePerUnit;
      return {
        herdId,
        date: lastDay,
        // Rounded like the value written on the lot, so that the sums agree.
        revenue: price?.times(quantity).toDecimalPlaces(MONEY_DECIMALS),
        isEstimated: lot.actualPricePerUnit === null,
        unpriced: price ? undefined : 'LOT',
      };
    });
  }

  /** The best margin first. */
  private async compareHerds(
    farmId: string,
    season: string,
    entries: HerdEntry[],
  ): Promise<HerdTotals[]> {
    const { from, to } = daysOf(season);
    const herds = await this.prisma.herd.findMany({
      where: {
        farmId,
        id: { in: [...new Set(entries.map(({ herdId }) => herdId))] },
      },
      select: {
        id: true,
        species: true,
        movements: {
          select: { type: true, quantity: true, date: true, animalId: true },
        },
      },
    });
    const ids = herds.map(({ id }) => id);
    const outputs = await this.prisma.production.groupBy({
      by: ['herdId', 'type'],
      where: { herdId: { in: ids }, date: { gte: from, lte: to } },
      _sum: { quantity: true, brokenEggs: true },
    });
    const animalIds = herds.flatMap(({ movements }) =>
      movements.flatMap(({ animalId }) => animalId ?? []),
    );
    // The weight follows the animal: it may have been written in another herd.
    const weighings = (
      await this.prisma.weighing.findMany({
        where: {
          OR: [
            { herdId: { in: ids }, animalId: null },
            { animalId: { in: animalIds } },
          ],
        },
      })
    ).map((own) => ({ ...own, weightKg: own.weightKg.toNumber() }));
    return herds
      .map((herd) => {
        const totals = livestockTotalOf(
          entries.filter(({ herdId }) => herdId === herd.id),
        );
        const output = outputs.find(({ herdId }) => herdId === herd.id);
        const life = {
          ...herd,
          weighings: weighings.filter(
            ({ herdId, animalId }) => animalId || herdId === herd.id,
          ),
        };
        const given = output && {
          type: output.type,
          quantity:
            (output._sum.quantity?.toNumber() ?? 0) -
            (output._sum.brokenEggs ?? 0),
        };
        return {
          herdId: herd.id,
          ...totals,
          ...unitCostOf(totals, life, given, { from, to }),
        };
      })
      .toSorted((a, b) => b.margin - a.margin);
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

/** The finished ones. What a reopened task had taken came back in stock. */
async function findWorks(
  client: Prisma.TransactionClient,
  where: { farmId: string; cropRotationId?: string },
): Promise<{ onParcels: Entry[]; onHerds: HerdEntry[] }> {
  const tasks = await client.task.findMany({
    where: { ...where, status: 'COMPLETED' },
    select: {
      id: true,
      title: true,
      parcelId: true,
      herdId: true,
      completedAt: true,
      laborQuantity: true,
      laborUnitCost: true,
      waterVolumeM3: true,
      cropRotation: planting,
      stockMovements: {
        select: {
          type: true,
          totalCost: true,
          inputItem: { select: { category: true } },
        },
      },
    },
  });
  const onParcels: Entry[] = [];
  const onHerds: HerdEntry[] = [];
  for (const {
    parcelId,
    herdId,
    completedAt,
    cropRotation,
    ...task
  } of tasks) {
    const date = completedAt!;
    const labor = laborCostOf(task.laborQuantity, task.laborUnitCost);
    const unpricedWork =
      task.laborQuantity && !task.laborUnitCost
        ? { taskId: task.id, title: task.title, date: toDay(date) }
        : undefined;
    if (parcelId) {
      onParcels.push({
        parcelId,
        planting: cropRotation,
        date,
        inputs: netCostOf(task.stockMovements),
        labor,
        unpricedWork,
        waterM3: task.waterVolumeM3,
      });
    } else {
      const isFeed = ({ inputItem }: (typeof task.stockMovements)[number]) =>
        inputItem.category === 'FEED';
      onHerds.push({
        // The database wants a parcel or a herd.
        herdId: herdId!,
        date,
        feed: netCostOf(task.stockMovements.filter(isFeed)),
        care: netCostOf(task.stockMovements.filter((own) => !isFeed(own))),
        labor,
        unpricedWork,
      });
    }
  }
  return { onParcels, onHerds };
}

async function findHarvests(
  client: Prisma.TransactionClient,
  where: { farmId: string; cropRotationId?: string },
): Promise<Entry[]> {
  const lots = await client.harvestLot.findMany({
    where,
    select: {
      id: true,
      parcelId: true,
      harvestDate: true,
      quantityKg: true,
      estimatedPricePerKg: true,
      actualPricePerKg: true,
      cropRotation: planting,
      stockEntries: { select: { harvestKg: true, totalCost: true } },
    },
  });
  return lots.map(({ id, parcelId, harvestDate, ...lot }) => {
    // The same values as those written on the lot, so that the sums agree.
    const { sale, stockedValue } = valueOf(lot);
    return {
      parcelId,
      planting: lot.cropRotation,
      date: harvestDate,
      harvest: {
        lotId: id,
        quantityKg: lot.quantityKg,
        sale,
        isEstimated: lot.actualPricePerKg === null,
        stocked: stockedValue,
      },
    };
  });
}

type Movement = { type: 'IN' | 'OUT'; totalCost: Prisma.Decimal };

/** What was taken, less what came back. */
const netCostOf = (movements: Movement[]): Prisma.Decimal =>
  movements.reduce(
    (sum, { type, totalCost }) =>
      type === 'OUT' ? sum.plus(totalCost) : sum.minus(totalCost),
    new Prisma.Decimal(0),
  );

/** Until today for the season that is not over. */
function daysOf(season: string): { from: Date; to: Date } {
  const [start, end] = season.split('-');
  const day = today();
  const last = `${end}-08-31`;
  return {
    from: new Date(`${start}-09-01`),
    to: new Date(last < day ? last : day),
  };
}
