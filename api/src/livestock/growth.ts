import type { Distribution } from './feeding.js';

const DAY = 86_400_000;

type Weight = { date: Date; weightKg: number };

const daysBetween = (from: Date, to: Date): number =>
  (to.getTime() - from.getTime()) / DAY;

/** Grams a day since the weighing before. Null for the first one. */
export function dailyGain(
  weighing: Weight,
  previous: Weight | undefined,
): number | null {
  if (!previous) return null;
  const days = daysBetween(previous.date, weighing.date);
  return days > 0
    ? Math.round(((weighing.weightKg - previous.weightKg) / days) * 1000)
    : null;
}

export type FeedConversion = {
  from: Date;
  to: Date;
  feedKg: number;
  /** Kilos of feed for a kilo of live weight. */
  ratio: number;
};

/** Null when the feed was not counted in kilos. */
export type FeedGiven = Distribution & { quantityKg: number | null };

/**
 * Kilos of feed for each kilo gained between the first and the last weighing. A
 * distribution made for several days counts for those of the period only.
 */
export function feedConversion(
  weighings: Weight[],
  given: FeedGiven[],
  headcount: number,
): FeedConversion | null {
  const sorted = weighings.toSorted((a, b) => +a.date - +b.date);
  const [first, last] = [sorted.at(0), sorted.at(-1)];
  if (!first || !last || first === last) return null;
  let feedKg = 0;
  for (const { date, durationDays, quantityKg } of given) {
    const days = durationDays ?? 1;
    const start = Math.max(+date, +first.date);
    const end = Math.min(+date + days * DAY, +last.date);
    if (end <= start) continue;
    if (quantityKg === null) return null;
    feedKg += (quantityKg * (end - start)) / DAY / days;
  }
  const gainKg = (last.weightKg - first.weightKg) * headcount;
  if (feedKg === 0 || gainKg <= 0) return null;
  return {
    from: first.date,
    to: last.date,
    feedKg: Math.round(feedKg),
    ratio: Math.round((feedKg / gainKg) * 100) / 100,
  };
}
