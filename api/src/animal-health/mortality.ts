import { isExit } from '../livestock/headcount.js';
import type { HerdMovement, Species } from '../generated/prisma/client.js';

const DAY = 86_400_000;

/** The deaths are counted over a week, today included. */
export const MORTALITY_DAYS = 7;
/**
 * The sources are in docs/valeurs-elevage.md. Poultry: the 3 % a week that Decision
 * 2005/734/EC set until 2017. The other animals: a choice of Ardi, because less than 2 %
 * of the adult cows and ewes die in five ordinary months.
 */
const maxMortalityOf = (species: Species): number =>
  species === 'POULTRY' ? 0.03 : 0.01;
/** A single death says nothing in a small herd. */
const MIN_DEATHS = 2;

export type Mortality = { deaths: number; rate: number };

/** Null when the deaths of the week are not abnormal. */
export function findMortality(
  species: Species,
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
  return deaths >= MIN_DEATHS && rate > maxMortalityOf(species)
    ? { deaths, rate }
    : null;
}
