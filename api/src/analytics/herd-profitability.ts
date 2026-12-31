import {
  Prisma,
  type ProductionType,
  type Species,
} from '../generated/prisma/client.js';
import { presentOn } from '../livestock/headcount.js';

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
  revenue?: Prisma.Decimal;
  /** The price of the lot is not the real one yet. */
  isEstimated?: boolean;
  /** Without any price: it counts for nothing in the margin. */
  unpriced?: 'LOT' | 'MOVEMENT';
};

export type LivestockTotals = {
  revenue: number;
  estimatedRevenue: number;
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
  const revenue = sum((entry) => entry.revenue);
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
 * The cost of what a herd gives. The cows bought are still there after years of milk:
 * their price is not in that of a liter. Hens and animals to fatten are used up, so
 * theirs is in that of an egg or of a kilo.
 */
export function unitCostOf(
  { purchaseCost, feedCost, careCost, laborCost }: LivestockTotals,
  herd: HerdLife,
  output: HerdOutput,
  season: { from: Date; to: Date },
): Pick<HerdTotals, 'product' | 'quantity' | 'costPerUnit'> {
  const product = output?.type ?? 'MEAT';
  const quantity = output ? output.quantity : liveWeightOf(herd, season);
  const cost =
    feedCost + careCost + laborCost + (product === 'MILK' ? 0 : purchaseCost);
  return {
    product,
    quantity,
    costPerUnit: quantity
      ? Number((cost / quantity).toFixed(UNIT_COST_DECIMALS))
      : null,
  };
}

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
