import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { refuseWithdrawal } from '../animal-health/withdrawal.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Herd,
  HerdMovement,
  Prisma,
  UserRole,
} from '../generated/prisma/client.js';
import { lockParcel } from '../parcels/parcels.service.js';
import { isEntry, isExit, isPossible } from './headcount.js';
import type {
  EndGrazingDto,
  HerdDetail,
  RecordMovementDto,
  StartGrazingDto,
  UpdateMovementDto,
} from './herd.dto.js';
import { readHerd } from './herds.service.js';
import { findHerd, lockLivestock } from './livestock-rules.js';
import { requireTrade, shareAmount } from './trade.js';

/** Everything that makes the number of animals, or their place, change. */
@Injectable()
export class MovementsService {
  constructor(private readonly prisma: PrismaService) {}

  record(
    farmId: string,
    herdId: string,
    role: UserRole,
    dto: RecordMovementDto,
  ): Promise<HerdDetail> {
    requireRole(role, dto.type);
    requireTrade(dto.type, dto.amount);
    return this.change(farmId, herdId, async (tx, herd) => {
      const target =
        dto.type === 'TRANSFER' ? await findTarget(tx, herd, dto) : null;
      if (herd.tracking === 'BATCH') await moveBatch(tx, herd, target, dto);
      else await moveAnimals(tx, herd, target, dto);
    });
  }

  /** The price is often known later, and says nothing about the number of animals. */
  price(
    farmId: string,
    herdId: string,
    id: string,
    { amount }: UpdateMovementDto,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      const { type } = await findMovement(tx, herdId, id);
      requireTrade(type, amount);
      await tx.herdMovement.update({
        where: { id },
        data: { amount: amount ?? null },
      });
    });
  }

  /** Takes back a movement written by mistake, and the other side of a transfer. */
  remove(farmId: string, herdId: string, id: string): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      const movement = await findMovement(tx, herdId, id);
      const sides = movement.transferId
        ? await tx.herdMovement.findMany({
            where: { transferId: movement.transferId },
          })
        : [movement];
      if (movement.animalId) {
        await requireLatest(tx, movement.animalId, movement);
        const origin = sides.find(({ type }) => type === 'TRANSFER_OUT');
        if (origin) {
          await tx.animal.update({
            where: { id: movement.animalId },
            data: { herdId: origin.herdId },
          });
        }
      }
      await tx.herdMovement.deleteMany({
        where: { id: { in: sides.map(({ id }) => id) } },
      });
      for (const side of sides) await requirePossible(tx, side.herdId);
    });
  }

  /** Leads the herd to a parcel. It leaves the one where it was on the same day. */
  startGrazing(
    farmId: string,
    herdId: string,
    { parcelId, startDate }: StartGrazingDto,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await lockParcel(tx, farmId, parcelId);
      const start = new Date(startDate);
      const last = await tx.grazing.findFirst({
        where: { herdId },
        orderBy: [{ startDate: 'desc' }, { endDate: 'desc' }],
      });
      if (last && start < (last.endDate ?? last.startDate)) {
        throw invalidField(
          'startDate',
          'isAfterLastGrazing',
          'startDate must follow the last grazing of this herd',
        );
      }
      if (last && !last.endDate) {
        if (last.parcelId === parcelId) {
          throw invalidField(
            'parcelId',
            'isAnotherParcel',
            'The herd already grazes on this parcel',
          );
        }
        await tx.grazing.update({
          where: { id: last.id },
          data: { endDate: start },
        });
      }
      await tx.grazing.create({
        data: { farmId, herdId, parcelId, startDate: start },
      });
    });
  }

  endGrazing(
    farmId: string,
    herdId: string,
    id: string,
    { endDate }: EndGrazingDto,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      const { startDate } = await findGrazing(tx, herdId, id, {
        endDate: null,
      });
      if (new Date(endDate) < startDate) {
        throw invalidField(
          'endDate',
          'isAfterStart',
          'endDate must follow startDate',
        );
      }
      await tx.grazing.update({
        where: { id },
        data: { endDate: new Date(endDate) },
      });
    });
  }

  removeGrazing(
    farmId: string,
    herdId: string,
    id: string,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findGrazing(tx, herdId, id);
      await tx.grazing.delete({ where: { id } });
    });
  }

  private change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<HerdDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      await write(tx, await findHerd(tx, farmId, herdId));
      return readHerd(tx, farmId, herdId);
    });
  }
}

/** A technician writes down what happens in the barn. The manager buys and sells. */
export function requireRole(role: UserRole, type: string): void {
  if (role === 'MANAGER' || type === 'BIRTH' || type === 'DEATH') return;
  throw new ForbiddenException({
    code: 'ROLE_NOT_ALLOWED',
    message: 'A technician records births and deaths only',
  });
}

/** The animal may be eaten: nobody knows what its buyer does with it. */
export const isForMeat = (type: string): boolean =>
  type === 'SALE' || type === 'SLAUGHTER';

async function findMovement(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
): Promise<HerdMovement> {
  const movement = await client.herdMovement.findFirst({
    where: { id, herdId },
  });
  if (!movement) {
    throw new NotFoundException({
      code: 'MOVEMENT_NOT_FOUND',
      message: 'This movement does not exist',
    });
  }
  return movement;
}

async function findTarget(
  client: Prisma.TransactionClient,
  herd: Herd,
  { toHerdId }: RecordMovementDto,
): Promise<Herd> {
  const target = toHerdId
    ? await client.herd.findFirst({
        where: {
          id: toHerdId,
          farmId: herd.farmId,
          species: herd.species,
          tracking: herd.tracking,
        },
      })
    : null;
  if (!target || target.id === herd.id) {
    throw invalidField(
      'toHerdId',
      'isSimilarHerd',
      'toHerdId must be another herd of the same species, followed the same way',
    );
  }
  return target;
}

async function moveBatch(
  client: Prisma.TransactionClient,
  herd: Herd,
  target: Herd | null,
  { type, date, quantity, animalIds, amount, notes }: RecordMovementDto,
): Promise<void> {
  if (!quantity || animalIds) {
    throw invalidField(
      quantity ? 'animalIds' : 'quantity',
      'suitsTracking',
      'Only the quantity is known for a batch',
    );
  }
  const day = new Date(date);
  if (isForMeat(type)) await refuseWithdrawal(client, herd, 'MEAT', day);
  await writeMovement(client, herd, target, {
    type,
    date: day,
    quantity,
    amount,
    notes,
  });
  await requirePossible(client, herd.id);
}

async function moveAnimals(
  client: Prisma.TransactionClient,
  herd: Herd,
  target: Herd | null,
  { type, date, quantity, animalIds, amount, notes }: RecordMovementDto,
): Promise<void> {
  if (isEntry(type)) {
    throw invalidField(
      'type',
      'suitsTracking',
      'Each animal of this herd is added with its tag number',
    );
  }
  if (!animalIds || quantity) {
    throw invalidField(
      animalIds ? 'quantity' : 'animalIds',
      'suitsTracking',
      'The animals that leave must be chosen',
    );
  }
  const animals = await client.animal.findMany({
    where: { id: { in: animalIds }, herdId: herd.id },
    include: { movements: true },
  });
  if (animals.length !== animalIds.length) {
    throw invalidField(
      'animalIds',
      'areInHerd',
      'The animals must be in this herd',
    );
  }
  const day = new Date(date);
  if (isForMeat(type)) {
    await refuseWithdrawal(client, herd, 'MEAT', day, animalIds);
  }
  const amounts = shareAmount(amount, animals.length);
  for (const [index, { id, movements }] of animals.entries()) {
    if (movements.some(({ type }) => isExit(type))) {
      throw conflict('ANIMAL_GONE', 'An animal has already left the farm');
    }
    if (movements.some((movement) => movement.date > day)) {
      throw invalidField(
        'date',
        'isAfterLastMovement',
        'date must follow the last movement of each animal',
      );
    }
    await writeMovement(client, herd, target, {
      type,
      date: day,
      quantity: 1,
      amount: amounts[index],
      notes,
      animalId: id,
    });
    if (target) {
      await client.animal.update({
        where: { id },
        data: { herdId: target.id },
      });
    }
  }
}

/** One line, or two that share an id for a transfer. */
async function writeMovement(
  client: Prisma.TransactionClient,
  herd: Herd,
  target: Herd | null,
  {
    type,
    ...values
  }: Pick<HerdMovement, 'date' | 'quantity'> & {
    type: RecordMovementDto['type'];
    amount?: number | null;
    notes?: string | null;
    animalId?: string;
  },
): Promise<void> {
  if (type !== 'TRANSFER') {
    await client.herdMovement.create({
      data: { ...values, type, herdId: herd.id },
    });
    return;
  }
  const transferId = randomUUID();
  await client.herdMovement.createMany({
    data: [
      { ...values, transferId, type: 'TRANSFER_OUT', herdId: herd.id },
      { ...values, transferId, type: 'TRANSFER_IN', herdId: target!.id },
    ],
  });
}

export async function requirePossible(
  client: Prisma.TransactionClient,
  herdId: string,
): Promise<void> {
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  if (!isPossible(movements)) {
    throw conflict(
      'NOT_ENOUGH_ANIMALS',
      'More animals would leave this herd than it had on that day',
    );
  }
}

/** The story of an animal is taken back from its end. Its arrival goes with it. */
async function requireLatest(
  client: Prisma.TransactionClient,
  animalId: string,
  movement: HerdMovement,
): Promise<void> {
  const latest = await client.herdMovement.findFirstOrThrow({
    where: { animalId },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  const isLatest = movement.transferId
    ? latest.transferId === movement.transferId
    : latest.id === movement.id;
  if (isEntry(movement.type) || !isLatest) {
    throw conflict(
      'MOVEMENT_LOCKED',
      'Only the last movement of an animal can be removed, and not its arrival',
    );
  }
}

async function findGrazing(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
  where: Prisma.GrazingWhereInput = {},
) {
  const grazing = await client.grazing.findFirst({
    where: { ...where, id, herdId },
  });
  if (!grazing) {
    throw new NotFoundException({
      code: 'GRAZING_NOT_FOUND',
      message: 'This grazing does not exist',
    });
  }
  return grazing;
}
