import {
  type AnimalProduct,
  type BatchTransfer,
  type Care,
  caresOfBatch,
  endOf,
  isWithheld,
  readBatchTransfers,
  readCares,
} from '../animal-health/withdrawal.js';
import type {
  AnimalLot,
  Herd,
  HerdMovement,
  Prisma,
} from '../generated/prisma/client.js';
import { presentOn } from '../livestock/headcount.js';
import { readProductionDays } from '../livestock/production-days.js';

const DAY = 86_400_000;

/** A lot, already declared or not. */
export type LotOfHerd = Pick<AnimalLot, 'type' | 'firstDay' | 'lastDay'> & {
  id?: string;
  quantity: number;
  herd: Herd;
};

/** What was done in the farm, read once for all its lots. */
export type HerdHistory = {
  cares: Care[];
  transfers: BatchTransfer[];
  /** Of the herds followed animal by animal. */
  movements: HerdMovement[];
};

export async function readHistory(
  client: Prisma.TransactionClient,
  farmId: string,
  lots: LotOfHerd[],
  after = new Date(Math.min(...lots.map(({ firstDay }) => +firstDay))),
): Promise<HerdHistory> {
  if (lots.length === 0) return { cares: [], transfers: [], movements: [] };
  const herdIds = lots
    .filter(({ herd }) => herd.tracking === 'INDIVIDUAL')
    .map(({ herd }) => herd.id);
  return {
    cares: await readCares(client, farmId, { after }),
    transfers: await readBatchTransfers(client, farmId),
    movements: await client.herdMovement.findMany({
      where: { herdId: { in: [...new Set(herdIds)] } },
    }),
  };
}

/** The cares of the animals that were in the herd on a day of the lot. */
export function caresOfLot(
  { herd, firstDay, lastDay }: LotOfHerd,
  { cares, transfers, movements }: HerdHistory,
  keep: (care: Care, day: Date) => boolean = () => true,
): Care[] {
  const found = new Set<Care>();
  for (let time = +firstDay; time <= +lastDay; time += DAY) {
    const day = new Date(time);
    const isThere = (id: string) =>
      presentOn(
        movements.filter(
          ({ herdId, animalId }) => herdId === herd.id && animalId === id,
        ),
        day,
      ) > 0;
    const own =
      herd.tracking === 'BATCH'
        ? caresOfBatch(herd.id, day, cares, transfers)
        : cares.filter(
            ({ animalIds, treatedOn }) =>
              treatedOn <= day && animalIds.some(isThere),
          );
    for (const care of own) if (keep(care, day)) found.add(care);
  }
  return [...found];
}

/** The one that ends last for this product. */
export const lastCare = (
  cares: Care[],
  product: AnimalProduct,
): Care | undefined =>
  cares
    .toSorted((a, b) => Number(endOf(a, product)) - Number(endOf(b, product)))
    .at(-1);

/**
 * The care that forbids the sale of a lot, if there is one. Nobody can tell the eggs of
 * a treated hen. The milk of a treated cow is set aside: the others can be sold, up to
 * what was written down for them.
 */
export async function findBrokenCare(
  client: Prisma.TransactionClient,
  lot: LotOfHerd,
  history: HerdHistory,
): Promise<Care | undefined> {
  const { id, herd, type, firstDay, lastDay, quantity } = lot;
  const care = lastCare(
    caresOfLot(lot, history, (care, day) => isWithheld(care, type, day)),
    type,
  );
  if (!care || herd.tracking === 'BATCH') return care;
  const days = await readProductionDays(client, herd, {
    from: firstDay,
    to: lastDay,
  });
  // The same milk is not sold twice, in two lots of the same days.
  const { _sum } = await client.animalLot.aggregate({
    where: {
      herdId: herd.id,
      id: { not: id },
      firstDay: { gte: firstDay },
      lastDay: { lte: lastDay },
    },
    _sum: { quantity: true },
  });
  const sellable = days.reduce(
    (sum, day) => sum + day.quantity - day.withheld,
    0,
  );
  const sold = quantity + (_sum.quantity?.toNumber() ?? 0);
  return Math.round(sold * 100) > Math.round(sellable * 100) ? care : undefined;
}
