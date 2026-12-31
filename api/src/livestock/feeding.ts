import { Prisma } from '../generated/prisma/client.js';

const DAY = 86_400_000;

/** Feed given out on a day. It lasts one day, unless it was written down for several. */
export type Distribution = { date: Date; durationDays: number | null };

/** The last day that has its feed. Null when nothing was ever given out. */
export function fedUntil(distributions: Distribution[]): Date | null {
  const ends = distributions.map(
    ({ date, durationDays }) =>
      date.getTime() + ((durationDays ?? 1) - 1) * DAY,
  );
  return ends.length > 0 ? new Date(Math.max(...ends)) : null;
}

/**
 * Whole days that the stock lasts. One item can feed several herds: they all count.
 * Null when nobody eats it.
 */
export function daysLeft(
  inStock: Prisma.Decimal,
  perDay: Prisma.Decimal[],
): number | null {
  const total = perDay.reduce(
    (sum, quantity) => sum.plus(quantity),
    new Prisma.Decimal(0),
  );
  return total.isZero() ? null : inStock.dividedBy(total).floor().toNumber();
}
