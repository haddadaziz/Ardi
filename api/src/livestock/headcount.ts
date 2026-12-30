import {
  HerdMovementType,
  HerdTracking,
  Species,
} from '../generated/prisma/enums.js';

/** How the animals come into a herd, apart from a transfer. */
export const ENTRY_TYPES = [
  HerdMovementType.INITIAL,
  HerdMovementType.BIRTH,
  HerdMovementType.PURCHASE,
] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/** How the animals leave the farm for good. */
export const EXIT_TYPES = [
  HerdMovementType.SALE,
  HerdMovementType.DEATH,
  HerdMovementType.SLAUGHTER,
] as const;
export type ExitType = (typeof EXIT_TYPES)[number];

export const isEntry = (type: string): type is EntryType =>
  ENTRY_TYPES.some((entry) => entry === type);

export const isExit = (type: string): type is ExitType =>
  EXIT_TYPES.some((exit) => exit === type);

type Movement = { type: HerdMovementType; quantity: number };

/** Positive when animals arrive, negative when they leave. */
const changeOf = ({ type, quantity }: Movement): number =>
  isEntry(type) || type === HerdMovementType.TRANSFER_IN ? quantity : -quantity;

export const headcountOf = (movements: Movement[]): number =>
  movements.reduce((count, movement) => count + changeOf(movement), 0);

/**
 * False when more animals leave than there were on that day, even if others came
 * later. The order inside a day does not matter: nobody writes it down.
 */
export function isPossible(movements: (Movement & { date: Date })[]): boolean {
  const changes = new Map<number, number>();
  for (const movement of movements) {
    const day = movement.date.getTime();
    changes.set(day, (changes.get(day) ?? 0) + changeOf(movement));
  }
  let count = 0;
  for (const [, change] of [...changes].sort(([a], [b]) => a - b)) {
    count += change;
    if (count < 0) return false;
  }
  return true;
}

/** Animals there at some time of the day: one that left on that day still counts. */
export const presentOn = (
  movements: (Movement & { date: Date })[],
  day: Date,
): number =>
  headcountOf(
    movements.filter((movement) =>
      changeOf(movement) > 0 ? movement.date <= day : movement.date < day,
    ),
  );

/** Cattle and camels each have an ear tag, poultry never does. Sheep and goats: both. */
export function canTrack(species: Species, tracking: HerdTracking): boolean {
  if (species === Species.POULTRY) return tracking === HerdTracking.BATCH;
  if (species === Species.CATTLE || species === Species.CAMEL)
    return tracking === HerdTracking.INDIVIDUAL;
  return true;
}
