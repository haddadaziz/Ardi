import type { Prisma, Task } from '../generated/prisma/client.js';
import { conflict } from '../common/errors/refusals.js';
import { toDay } from '../parcels/season.js';

const DAY = 86_400_000;

export const PRODUCTS = ['MEAT', 'MILK', 'EGG'] as const;
export type AnimalProduct = (typeof PRODUCTS)[number];

/** A care that is done, with the first day on which each product can be sold again. */
export type Care = Pick<
  Task,
  'id' | 'title' | 'meatEndDate' | 'milkEndDate' | 'eggEndDate'
> & {
  herdId: string;
  treatedOn: Date;
  /** Empty for a batch: all of it was treated. */
  animalIds: string[];
};

/** Animals of a batch that joined another one: nobody can tell them apart any more. */
export type BatchTransfer = {
  id: string;
  from: string;
  to: string;
  date: Date;
};

/**
 * The period starts after the last dose. A product with no period at all can be sold
 * during the treatment too.
 */
export const withdrawalEndOf = (
  treatedOn: Date,
  durationDays: number,
  days: number,
): Date =>
  days === 0
    ? treatedOn
    : new Date(treatedOn.getTime() + (durationDays - 1 + days) * DAY);

export const endOf = (care: Care, product: AnimalProduct): Date | null =>
  ({
    MEAT: care.meatEndDate,
    MILK: care.milkEndDate,
    EGG: care.eggEndDate,
  })[product];

export function isWithheld(
  care: Care,
  product: AnimalProduct,
  day: Date,
): boolean {
  const end = endOf(care, product);
  return end !== null && care.treatedOn <= day && end > day;
}

/** Every care that the animals of a batch may have received, in it or before joining it. */
export function caresOfBatch(
  herdId: string,
  day: Date,
  cares: Care[],
  transfers: BatchTransfer[],
): Care[] {
  const found = new Set<Care>();
  const seen = new Set<string>();
  const visit = (id: string, until: Date) => {
    for (const care of cares) {
      if (care.herdId === id && care.treatedOn <= until) found.add(care);
    }
    for (const transfer of transfers) {
      const { from, to, date } = transfer;
      if (to !== id || date > until || seen.has(transfer.id)) continue;
      seen.add(transfer.id);
      visit(from, date);
    }
  };
  visit(herdId, day);
  return [...found];
}

/** Those that still last after the given day, or all of them. */
export async function readCares(
  client: Prisma.TransactionClient,
  farmId: string,
  { after, ...where }: Prisma.TaskWhereInput & { after?: Date } = {},
): Promise<Care[]> {
  const tasks = await client.task.findMany({
    where: {
      ...where,
      farmId,
      status: 'COMPLETED',
      type: { in: ['VACCINATION', 'VET_TREATMENT'] },
      ...(after && {
        OR: [
          { meatEndDate: { gt: after } },
          { milkEndDate: { gt: after } },
          { eggEndDate: { gt: after } },
        ],
      }),
    },
    include: { animals: { select: { animalId: true } } },
  });
  return tasks.map(({ animals, herdId, completedAt, ...task }) => ({
    ...task,
    // Required by the database for a care that is done.
    herdId: herdId!,
    treatedOn: completedAt!,
    animalIds: animals.map(({ animalId }) => animalId),
  }));
}

export async function readBatchTransfers(
  client: Prisma.TransactionClient,
  farmId: string,
): Promise<BatchTransfer[]> {
  const sides = await client.herdMovement.findMany({
    where: { herd: { farmId }, animalId: null, transferId: { not: null } },
    select: { transferId: true, herdId: true, type: true, date: true },
  });
  const origins = new Map(
    sides
      .filter(({ type }) => type === 'TRANSFER_OUT')
      .map(({ transferId, herdId }) => [transferId, herdId]),
  );
  return sides
    .filter(({ type }) => type === 'TRANSFER_IN')
    .map(({ transferId, herdId, date }) => ({
      id: transferId!,
      from: origins.get(transferId)!,
      to: herdId,
      date,
    }));
}

/**
 * Refuses to sell a product during a withdrawal period. The livestock must be locked
 * before, so that a care cannot slip in. Without animals, the whole batch is concerned.
 */
export async function refuseWithdrawal(
  client: Prisma.TransactionClient,
  { id: herdId, farmId }: { id: string; farmId: string },
  product: AnimalProduct,
  day: Date,
  animalIds?: string[],
): Promise<void> {
  const cares = animalIds
    ? await readCares(client, farmId, {
        after: day,
        animals: { some: { animalId: { in: animalIds } } },
      })
    : caresOfBatch(
        herdId,
        day,
        await readCares(client, farmId, { after: day }),
        await readBatchTransfers(client, farmId),
      );
  const ends = cares
    .filter((care) => isWithheld(care, product, day))
    .map((care) => endOf(care, product)!.getTime());
  if (ends.length > 0) {
    throw conflict(
      'WITHDRAWAL_ACTIVE',
      `The withdrawal period ends on ${toDay(new Date(Math.max(...ends)))}`,
    );
  }
}
