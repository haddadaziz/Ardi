import { type HarvestLot, Prisma } from '../generated/prisma/client.js';

const MONEY_DECIMALS = 2;
const NOTHING = new Prisma.Decimal(0);

type Lot = Pick<
  HarvestLot,
  'quantityKg' | 'estimatedPricePerKg' | 'actualPricePerKg'
> & {
  stockEntries: {
    harvestKg: Prisma.Decimal | null;
    totalCost: Prisma.Decimal;
  }[];
};

export type LotValue = {
  stockedKg: Prisma.Decimal;
  /** At the cost written in the stock: the herd that eats it pays the same. */
  stockedValue: Prisma.Decimal;
  /** What is not in stock, at its price. Empty while it has none. */
  sale: Prisma.Decimal | null;
};

/** What a lot brings: a part can be sold, and the other kept to feed the herds. */
export function valueOf(lot: Lot): LotValue {
  const stockedKg = lot.stockEntries.reduce(
    (sum, { harvestKg }) => sum.plus(harvestKg ?? 0),
    NOTHING,
  );
  const stockedValue = lot.stockEntries.reduce(
    (sum, { totalCost }) => sum.plus(totalCost),
    NOTHING,
  );
  const left = lot.quantityKg.minus(stockedKg);
  const price = lot.actualPricePerKg ?? lot.estimatedPricePerKg;
  return {
    stockedKg,
    stockedValue,
    sale: left.isZero()
      ? NOTHING
      : (price?.times(left).toDecimalPlaces(MONEY_DECIMALS) ?? null),
  };
}
