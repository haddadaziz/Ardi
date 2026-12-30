import { type InputItem, Prisma } from '../generated/prisma/client.js';
import { MovementType, type StockReason } from '../generated/prisma/enums.js';

const COST_DECIMALS = 4;
const MONEY_DECIMALS = 2;

/** What is in stock, and the average price it was bought at. */
export type Level = { quantity: Prisma.Decimal; unitCost: Prisma.Decimal };

type Movement = Level & { type: MovementType };

export const EMPTY: Level = {
  quantity: new Prisma.Decimal(0),
  unitCost: new Prisma.Decimal(0),
};

/**
 * What comes in is mixed with what was there, so the price becomes the average of the
 * two. What goes out leaves at that price, and does not change it.
 */
export function levelAfter(level: Level, movement: Movement): Level {
  if (movement.type === MovementType.OUT) {
    return {
      ...level,
      quantity: level.quantity.minus(movement.quantity),
    };
  }
  const quantity = level.quantity.plus(movement.quantity);
  return {
    quantity,
    unitCost: level.quantity
      .times(level.unitCost)
      .plus(movement.quantity.times(movement.unitCost))
      .dividedBy(quantity)
      .toDecimalPlaces(COST_DECIMALS),
  };
}

/** Reads the whole journal again, in the order in which it was written. */
export const levelOf = (movements: Movement[]): Level =>
  movements.reduce(levelAfter, EMPTY);

export const totalOf = ({ quantity, unitCost }: Level): Prisma.Decimal =>
  quantity.times(unitCost).toDecimalPlaces(MONEY_DECIMALS);

export const STOCK_STATUSES = ['OK', 'LOW', 'OUT'] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

/** Low once under the threshold, not when it is just reached. */
export function statusOf({
  quantityInStock,
  lowStockThreshold,
}: Pick<InputItem, 'quantityInStock' | 'lowStockThreshold'>): StockStatus {
  if (quantityInStock.isZero()) return 'OUT';
  return quantityInStock.lessThan(lowStockThreshold) ? 'LOW' : 'OK';
}

/** What a technician may write down: they use the stock, the manager buys and counts. */
export const FIELD_REASONS: StockReason[] = ['USE', 'LOSS'];
