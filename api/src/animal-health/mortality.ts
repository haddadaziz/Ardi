import { isExit } from '../livestock/headcount.js';
import type { HerdMovement } from '../generated/prisma/client.js';

const DAY = 86_400_000;

/** The deaths are counted over a week, today included. */
export const MORTALITY_DAYS = 7;
/**
 * More than 3 % in a week: the threshold that Decision 2005/734/EC set for commercial
 * poultry. Ardi uses it for every species, as a mark that a veterinarian must confirm.
 */
export const MAX_MORTALITY = 0.03;
/** A single death says nothing in a small herd. */
const MIN_DEATHS = 2;

export type Mortality = { deaths: number; rate: number };

/** Null when the deaths of the week are not abnormal. */
export function findMortality(
  headcount: number,
  movements: Pick<HerdMovement, 'type' | 'date' | 'quantity'>[],
  today: Date,
): Mortality | null {
  const start = new Date(today.getTime() - (MORTALITY_DAYS - 1) * DAY);
  const count = (matches: (type: string) => boolean) =>
    movements
      .filter(({ type, date }) => matches(type) && date >= start)
      .reduce((sum, { quantity }) => sum + quantity, 0);
  const deaths = count((type) => type === 'DEATH');
  // Everyone who was there during the week.
  const present =
    headcount + count((type) => isExit(type) || type === 'TRANSFER_OUT');
  const rate = present > 0 ? deaths / present : 0;
  return deaths >= MIN_DEATHS && rate > MAX_MORTALITY ? { deaths, rate } : null;
}
