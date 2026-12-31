import { Prisma } from '../generated/prisma/client.js';
import { seasonOf, today, toDay } from '../parcels/season.js';

const MONEY_DECIMALS = 2;
const NOTHING = new Prisma.Decimal(0);

/** Cut again and again for years, like an orchard, although it is sown. */
const LASTING_CROPS = ['ALFALFA'];

export type Planting = {
  id: string;
  sowingDate: Date;
  endDate: Date | null;
  crop: { code: string; isPerennial: boolean };
};

/** A work whose labor has no price yet: its cost is missing. */
export type UnpricedWork = { taskId: string; title: string; date: string };

/** What a finished work cost, or what a lot is worth. */
export type Entry = {
  parcelId: string;
  /** Empty when the parcel was bare that day. */
  planting: Planting | null;
  date: Date;
  inputs?: Prisma.Decimal;
  labor?: Prisma.Decimal;
  unpricedWork?: UnpricedWork;
  waterM3?: Prisma.Decimal | null;
  harvest?: {
    lotId: string;
    quantityKg: Prisma.Decimal;
    /** What is sold or to sell. Empty while the manager has not written a price. */
    sale: Prisma.Decimal | null;
    isEstimated: boolean;
    /** What was kept to feed the herds, at the cost written in the stock. */
    stocked: Prisma.Decimal;
  };
};

export type Totals = {
  revenue: number;
  /** The part of the revenue that comes from estimated prices. */
  estimatedRevenue: number;
  /** The part that went in stock to feed the herds: they pay it when they eat it. */
  stockedRevenue: number;
  inputCost: number;
  laborCost: number;
  margin: number;
  harvestedKg: number;
  /** Empty until something is harvested. */
  costPerKg: number | null;
  waterM3: number;
  /** Lots without any price: they count for nothing in the revenue. */
  unpricedLots: number;
};

export type ParcelTotals = Totals & { parcelId: string; cropCodes: string[] };
export type CropTotals = Totals & {
  /** Empty for the works done on a bare parcel. */
  cropCode: string | null;
  parcelIds: string[];
};

/**
 * The farming year in which each entry counts, from September to August.
 *
 * A crop sown in one year and sold in the next would show a loss, then a profit: all of
 * it counts in the year of its last harvest or, before that, in the current one. An
 * orchard has costs and harvests every year, so each one counts on its own day.
 */
export function seasonsOf(
  entries: Entry[],
  day: string = today(),
): Map<Entry, string> {
  const lastHarvests = new Map<string, Date>();
  for (const { planting, harvest, date } of entries) {
    if (!planting || !harvest) continue;
    const last = lastHarvests.get(planting.id);
    if (!last || last < date) lastHarvests.set(planting.id, date);
  }
  const seasonOfEntry = ({ planting, date }: Entry): string => {
    if (!planting || isLasting(planting)) return seasonOf(toDay(date));
    const end = lastHarvests.get(planting.id) ?? planting.endDate;
    const sown = toDay(planting.sowingDate);
    return seasonOf(end ? toDay(end) : sown > day ? sown : day);
  };
  return new Map(entries.map((entry) => [entry, seasonOfEntry(entry)]));
}

const isLasting = ({ crop }: Planting) =>
  crop.isPerennial || LASTING_CROPS.includes(crop.code);

export function totalOf(entries: Entry[]): Totals {
  const sum = (read: (entry: Entry) => Prisma.Decimal | null | undefined) =>
    entries.reduce((total, entry) => total.plus(read(entry) ?? 0), NOTHING);
  const stocked = sum(({ harvest }) => harvest?.stocked);
  const revenue = sum(({ harvest }) => harvest?.sale).plus(stocked);
  const inputs = sum((entry) => entry.inputs);
  const labor = sum((entry) => entry.labor);
  const harvested = sum(({ harvest }) => harvest?.quantityKg);
  return {
    revenue: revenue.toNumber(),
    estimatedRevenue: sum(({ harvest }) =>
      harvest?.isEstimated ? harvest.sale : null,
    ).toNumber(),
    stockedRevenue: stocked.toNumber(),
    inputCost: inputs.toNumber(),
    laborCost: labor.toNumber(),
    margin: revenue.minus(inputs).minus(labor).toNumber(),
    harvestedKg: harvested.toNumber(),
    costPerKg: perKg(inputs.plus(labor), harvested),
    waterM3: sum((entry) => entry.waterM3).toNumber(),
    unpricedLots: entries.filter(
      ({ harvest }) => harvest && harvest.sale === null,
    ).length,
  };
}

const perKg = (cost: Prisma.Decimal, quantity: Prisma.Decimal) =>
  quantity.isZero()
    ? null
    : cost.dividedBy(quantity).toDecimalPlaces(MONEY_DECIMALS).toNumber();

export const byParcel = (entries: Entry[]): ParcelTotals[] =>
  [...groupBy(entries, ({ parcelId }) => parcelId)]
    .map(([parcelId, own]) => ({
      parcelId,
      cropCodes: unique(
        own.flatMap(({ planting }) => planting?.crop.code ?? []),
      ),
      ...totalOf(own),
    }))
    .toSorted(bestFirst);

export const byCrop = (entries: Entry[]): CropTotals[] =>
  [...groupBy(entries, ({ planting }) => planting?.crop.code ?? null)]
    .map(([cropCode, own]) => ({
      cropCode,
      parcelIds: unique(own.map(({ parcelId }) => parcelId)),
      ...totalOf(own),
    }))
    .toSorted(bestFirst);

function groupBy<K>(
  entries: Entry[],
  keyOf: (entry: Entry) => K,
): Map<K, Entry[]> {
  const groups = new Map<K, Entry[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

const bestFirst = (a: Totals, b: Totals) => b.margin - a.margin;

/**
 * The cost of a kilo for the whole farm leaves out the crops that gave nothing yet:
 * their costs would weigh on the kilos of the others.
 */
export function costPerHarvestedKg(entries: Entry[]): number | null {
  const plots = groupBy(
    entries,
    ({ parcelId, planting }) => `${parcelId} ${planting?.id}`,
  );
  const harvested = [...plots.values()].filter((plot) =>
    plot.some(({ harvest }) => harvest),
  );
  return totalOf(harvested.flat()).costPerKg;
}
