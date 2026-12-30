import { ConflictException, NotFoundException } from '@nestjs/common';
import type {
  Building,
  Grazing,
  Herd,
  Prisma,
} from '../generated/prisma/client.js';
import { headcountOf } from './headcount.js';

export type HerdSummary = Herd & {
  headcount: number;
  /** First day with animals. */
  arrivalDate: Date | null;
  /** Where it grazes now. */
  grazings: Grazing[];
};

/**
 * Makes two changes of the livestock of a farm follow each other: the number of
 * animals is read, checked, then changed. Reading and the other modules do not wait.
 */
export async function lockLivestock(
  client: Prisma.TransactionClient,
  farmId: string,
): Promise<void> {
  await client.$queryRaw`
    SELECT 1 FROM farms WHERE id = ${farmId}::uuid FOR NO KEY UPDATE`;
}

/** The answer is the same for another farm: what it has is not revealed. */
export async function findBuilding(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<Building> {
  const building = await client.building.findFirst({ where: { id, farmId } });
  if (!building) {
    throw new NotFoundException({
      code: 'BUILDING_NOT_FOUND',
      message: 'This building does not exist',
    });
  }
  return building;
}

export async function findHerd(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<Herd> {
  const herd = await client.herd.findFirst({ where: { id, farmId } });
  if (!herd) {
    throw new NotFoundException({
      code: 'HERD_NOT_FOUND',
      message: 'This herd does not exist',
    });
  }
  return herd;
}

/** The herds with their number of animals, added up by the database. */
export async function summarizeHerds(
  client: Prisma.TransactionClient,
  where: Prisma.HerdWhereInput & { farmId: string },
): Promise<HerdSummary[]> {
  const herds = await client.herd.findMany({
    where,
    include: { grazings: { where: { endDate: null } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const totals = await client.herdMovement.groupBy({
    by: ['herdId', 'type'],
    where: { herd: where },
    _sum: { quantity: true },
    _min: { date: true },
  });
  return herds.map((herd) => {
    const own = totals.filter(({ herdId }) => herdId === herd.id);
    const days = own.flatMap(({ _min }) => _min.date?.getTime() ?? []);
    return {
      ...herd,
      headcount: headcountOf(
        own.map(({ type, _sum }) => ({ type, quantity: _sum.quantity ?? 0 })),
      ),
      arrivalDate: days.length > 0 ? new Date(Math.min(...days)) : null,
    };
  });
}

export const conflict = (code: string, message: string) =>
  new ConflictException({ code, message });
