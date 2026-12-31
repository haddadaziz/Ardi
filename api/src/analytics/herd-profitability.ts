import {
  Prisma,
  type ProductionType,
  type Species,
} from '../generated/prisma/client.js';
import { presentOn } from '../livestock/headcount.js';
import type { UnpricedWork } from './profitability.js';

const NOTHING = new Prisma.Decimal(0);
const UNIT_COST_DECIMALS = 3;

/** What a herd paid or received on a day. */
export type HerdEntry = {
  herdId: string;
  date: Date;
  purchase?: Prisma.Decimal;
  feed?: Prisma.Decimal;
  care?: Prisma.Decimal;
  labor?: Prisma.Decimal;
  unpricedWork?: UnpricedWork;
  revenue?: Prisma.Decimal;
  /** Manure kept for the parcels. */
  stocked?: Prisma.Decimal;
  /** The price of the lot is not the real one yet. */
  isEstimated?: boolean;
  /** Without any price: it counts for nothing in the margin. */
  unpriced?: 'LOT' | 'MOVEMENT';
};

export type LivestockTotals = {
  revenue: number;
  estimatedRevenue: number;
  /** The manure kept for the parcels: they pay it when it is spread. */
  stockedRevenue: number;
  purchaseCost: number;
  feedCost: number;
  careCost: number;
  laborCost: number;
  margin: number;
  unpricedLots: number;
  unpricedMovements: number;
};

export type HerdProduct = ProductionType | 'MEAT';

export type HerdTotals = LivestockTotals & {
  herdId: string;
  /** What its cost is divided by: liters, eggs or kilos of live weight. */
  product: HerdProduct;
  quantity: number | null;
  costPerUnit: number | null;
};

export function livestockTotalOf(entries: HerdEntry[]): LivestockTotals {
  const sum = (read: (entry: HerdEntry) => Prisma.Decimal | undefined) =>
    entries.reduce((total, entry) => total.plus(read(entry) ?? 0), NOTHING);
  const stocked = sum((entry) => entry.stocked);
  const revenue = sum((entry) => entry.revenue).plus(stocked);
  const purchases = sum((entry) => entry.purchase);
  const feed = sum((entry) => entry.feed);
  const care = sum((entry) => entry.care);
  const labor = sum((entry) => entry.labor);
  const count = (kind: HerdEntry['unpriced']) =>
    entries.filter(({ unpriced }) => unpriced === kind).length;
  return {
    revenue: revenue.toNumber(),
    estimatedRevenue: sum((entry) =>
      entry.isEstimated ? entry.revenue : undefined,
    ).toNumber(),
    stockedRevenue: stocked.toNumber(),
    purchaseCost: purchases.toNumber(),
    feedCost: feed.toNumber(),
    careCost: care.toNumber(),
    laborCost: labor.toNumber(),
    margin: revenue
      .minus(purchases)
      .minus(feed)
      .minus(care)
      .minus(labor)
      .toNumber(),
    unpricedLots: count('LOT'),
    unpricedMovements: count('MOVEMENT'),
  };
}

/** What is known of a herd, whatever the season. */
export type HerdLife = {
  id: string;
  species: Species;
  movements: {
    type: Parameters<typeof presentOn>[0][number]['type'];
    quantity: number;
    date: Date;
    animalId: string | null;
  }[];
  weighings: { date: Date; animalId: string | null; weightKg: number }[];
};

/** What it gave during the season, without the broken eggs. */
export type HerdOutput = { type: ProductionType; quantity: number } | undefined;

/**
 * The cost of what a herd gives. The animals bought for milk or for breeding stay for
 * years: their price is in the margin, not in the cost of a liter or of a kilo. Hens and
 * animals to fatten are used up, so theirs is in that of an egg or of a kilo.
 */
export function unitCostOf(
  { purchaseCost, feedCost, careCost, laborCost }: LivestockTotals,
  herd: HerdLife,
  output: HerdOutput,
  season: { from: Date; to: Date },
): Pick<HerdTotals, 'product' | 'quantity' | 'costPerUnit'> {
  const product = output?.type ?? 'MEAT';
  const quantity = output ? output.quantity : liveWeightOf(herd, season);
  const isKept = product === 'MILK' || (product === 'MEAT' && hasBirths(herd));
  const cost = feedCost + careCost + laborCost + (isKept ? 0 : purchaseCost);
  return {
    product,
    quantity,
    costPerUnit: quantity
      ? Number((cost / quantity).toFixed(UNIT_COST_DECIMALS))
      : null,
  };
}

/** A herd that gives births is kept for breeding. Without any, it is there to fatten. */
const hasBirths = ({ movements }: HerdLife) =>
  movements.some(({ type }) => type === 'BIRTH');

/**
 * Kilos of the animals sold or slaughtered during the season, at their last weighing.
 * A flock of poultry is raised all together: those still there count too. Null as soon
 * as one weight is missing, since the cost of a kilo would be too high.
 */
export function liveWeightOf(
  { species, movements, weighings }: HerdLife,
  { from, to }: { from: Date; to: Date },
): number | null {
  const weightOn = (day: Date, animalId: string | null) =>
    weighings
      .filter((own) => own.animalId === animalId && own.date <= day)
      .toSorted((a, b) => +a.date - +b.date)
      .at(-1)?.weightKg;
  const animals = movements
    .filter(
      ({ type, date }) =>
        (type === 'SALE' || type === 'SLAUGHTER') && date >= from && date <= to,
    )
    .map(({ date, quantity, animalId }) => ({ date, quantity, animalId }));
  if (species === 'POULTRY') {
    // From the day after, so that those that left on the last day count once.
    const quantity = presentOn(movements, new Date(+to + 86_400_000));
    if (quantity > 0) animals.push({ date: to, quantity, animalId: null });
  }
  let total = 0;
  for (const { date, quantity, animalId } of animals) {
    const weight = weightOn(date, animalId);
    if (weight === undefined) return null;
    total += weight * quantity;
  }
  return total > 0 ? Number(total.toFixed(1)) : null;
}
