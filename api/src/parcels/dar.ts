import { conflict } from '../common/errors/refusals.js';
import type { Prisma } from '../generated/prisma/client.js';
import { toDay } from './season.js';

type Treatment = {
  completedAt: Date | null;
  /** First day on which a harvest is allowed again. */
  darEndDate: Date | null;
};

/** The treatments whose pre-harvest interval (DAR) runs on that day. */
export const blocksHarvestOn = (day: Date) =>
  ({
    status: 'COMPLETED',
    completedAt: { lte: day },
    darEndDate: { gt: day },
  }) satisfies Prisma.TaskWhereInput;

/** The same rule, for treatments already read. */
export const isBlocking = (
  { completedAt, darEndDate }: Treatment,
  day: Date,
): boolean =>
  completedAt !== null &&
  darEndDate !== null &&
  completedAt <= day &&
  darEndDate > day;

/** The parcel must be locked before, so that a treatment cannot slip in. */
export async function refuseDar(
  client: Prisma.TransactionClient,
  parcelId: string,
  day: Date,
): Promise<void> {
  const treatment = await client.task.findFirst({
    where: { parcelId, ...blocksHarvestOn(day) },
    orderBy: { darEndDate: 'desc' },
  });
  if (treatment) {
    throw conflict(
      'DAR_ACTIVE',
      `The pre-harvest interval ends on ${toDay(treatment.darEndDate!)}`,
    );
  }
}
