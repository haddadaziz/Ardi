import { Injectable } from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { canTrack } from './headcount.js';
import { requireTrade } from './trade.js';
import type { CreateHerdDto, HerdDetail, UpdateHerdDto } from './herd.dto.js';
import {
  findBuilding,
  findHerd,
  type HerdSummary,
  lockLivestock,
  summarizeHerds,
} from './livestock-rules.js';

@Injectable()
export class HerdsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(farmId: string): Promise<HerdSummary[]> {
    return summarizeHerds(this.prisma, { farmId });
  }

  find(farmId: string, id: string): Promise<HerdDetail> {
    return readHerd(this.prisma, farmId, id);
  }

  create(
    farmId: string,
    { entry, buildingId, ...values }: CreateHerdDto,
  ): Promise<HerdDetail> {
    if (!canTrack(values.species, values.tracking)) {
      throw invalidField(
        'tracking',
        'suitsSpecies',
        'Cattle and camels are followed one by one, poultry as a batch',
      );
    }
    if (entry && values.tracking === 'INDIVIDUAL') {
      throw invalidField(
        'entry',
        'isBatch',
        'Each animal of this herd is added with its tag number',
      );
    }
    if (entry) requireTrade(entry.type, entry.amount);
    return this.change(farmId, async (tx) => {
      if (buildingId) await findBuilding(tx, farmId, buildingId);
      const { id } = await tx.herd.create({
        data: { ...values, farmId, buildingId },
      });
      if (entry) {
        await tx.herdMovement.create({
          data: {
            herdId: id,
            type: entry.type,
            date: new Date(entry.date),
            quantity: entry.quantity,
            amount: entry.amount,
          },
        });
      }
      return id;
    });
  }

  update(
    farmId: string,
    id: string,
    { buildingId, ...values }: UpdateHerdDto,
  ): Promise<HerdDetail> {
    return this.change(farmId, async (tx) => {
      await findHerd(tx, farmId, id);
      if (buildingId) await findBuilding(tx, farmId, buildingId);
      await tx.herd.update({
        where: { id },
        data: { ...values, buildingId },
      });
      return id;
    });
  }

  /** For a herd created by mistake. Its animals and its movements go with it. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      await findHerd(tx, farmId, id);
      const transfer = await tx.herdMovement.findFirst({
        where: { herdId: id, transferId: { not: null } },
      });
      if (transfer) {
        throw conflict(
          'HERD_IN_USE',
          'The number of animals of another herd depends on this one',
        );
      }
      const task = await tx.task.findFirst({ where: { herdId: id } });
      if (task) {
        throw conflict('HERD_HAS_TASKS', 'Tasks are attached to this herd');
      }
      const some = { some: {} };
      const recorded = await tx.herd.findFirst({
        where: {
          id,
          OR: [
            { breedings: some },
            { outputs: some },
            { weighings: some },
            { lots: some },
            { manure: some },
          ],
        },
      });
      if (recorded) {
        throw conflict(
          'HERD_HAS_RECORDS',
          'Breedings, productions, weighings, lots or manure are attached to this herd',
        );
      }
      await tx.herd.delete({ where: { id } });
    });
  }

  private change(
    farmId: string,
    write: (tx: Prisma.TransactionClient) => Promise<string>,
  ): Promise<HerdDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      return readHerd(tx, farmId, await write(tx));
    });
  }
}

export async function readHerd(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<HerdDetail> {
  await findHerd(client, farmId, id);
  const [herd] = await summarizeHerds(client, { farmId, id });
  const animals = await client.animal.findMany({
    where: { herdId: id },
    include: {
      mother: { select: { tagNumber: true } },
      movements: { select: { type: true } },
      photo: { select: { updatedAt: true } },
    },
    orderBy: { tagNumber: 'asc' },
  });
  const movements = await client.herdMovement.findMany({
    where: { herdId: id },
    include: { animal: { select: { tagNumber: true } } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  const grazings = await client.grazing.findMany({
    where: { herdId: id },
    orderBy: [{ startDate: 'desc' }, { endDate: 'desc' }],
  });
  const transferIds = movements.flatMap(({ transferId }) => transferId ?? []);
  const others = await client.herdMovement.findMany({
    where: { transferId: { in: transferIds }, herdId: { not: id } },
    select: { transferId: true, herd: { select: { name: true } } },
  });
  const otherHerds = new Map(
    others.map(({ transferId, herd }) => [transferId, herd.name]),
  );
  return {
    herd,
    animals,
    grazings,
    movements: movements.map((movement) => ({
      ...movement,
      otherHerd: movement.transferId
        ? (otherHerds.get(movement.transferId) ?? null)
        : null,
    })),
  };
}
