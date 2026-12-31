import { Injectable } from '@nestjs/common';
import { invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { today } from '../parcels/season.js';
import { laborCostOf } from '../tasks/task-rules.js';
import { daysLeft, fedUntil } from './feeding.js';
import type { HerdFeeding, SaveRationDto } from './feeding.dto.js';
import { findHerd, lockLivestock, summarizeHerds } from './livestock-rules.js';

const DAY = 86_400_000;
const COST_DAYS = 30;
const MAX_DISTRIBUTIONS = 200;

/** What the herds eat. The feed itself is given out by a task of the type FEEDING. */
@Injectable()
export class RationsService {
  constructor(private readonly prisma: PrismaService) {}

  find(farmId: string, herdId: string): Promise<HerdFeeding> {
    return readFeeding(this.prisma, farmId, herdId);
  }

  /** The new ration replaces the one before. Without any line, there is none. */
  save(
    farmId: string,
    herdId: string,
    { lines }: SaveRationDto,
  ): Promise<HerdFeeding> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      await findHerd(tx, farmId, herdId);
      const items = await tx.inputItem.count({
        where: {
          id: { in: lines.map(({ itemId }) => itemId) },
          farmId,
          category: 'FEED',
          isArchived: false,
        },
      });
      if (items !== lines.length) {
        throw invalidField(
          'lines',
          'areFeed',
          'A ration is made of the feed items in stock',
        );
      }
      await tx.rationLine.deleteMany({ where: { herdId } });
      await tx.rationLine.createMany({
        data: lines.map(({ itemId, quantityPerDay }) => ({
          herdId,
          inputItemId: itemId,
          quantityPerDay,
        })),
      });
      return readFeeding(tx, farmId, herdId);
    });
  }
}

async function readFeeding(
  client: Prisma.TransactionClient,
  farmId: string,
  herdId: string,
): Promise<HerdFeeding> {
  await findHerd(client, farmId, herdId);
  const herds = await summarizeHerds(client, { farmId });
  const lines = await client.rationLine.findMany({
    where: { herd: { farmId } },
    include: { inputItem: true },
    orderBy: { inputItem: { name: 'asc' } },
  });
  // An empty building eats nothing, even if its ration is still written.
  const eats = (id: string) =>
    herds.some((herd) => herd.id === id && herd.headcount > 0);
  const tasks = await client.task.findMany({
    where: { farmId, herdId, type: 'FEEDING', status: 'COMPLETED' },
    include: {
      inputs: {
        include: { inputItem: { select: { name: true, unit: true } } },
        orderBy: { inputItem: { name: 'asc' } },
      },
      stockMovements: { select: { type: true, totalCost: true } },
    },
    orderBy: [{ completedAt: 'desc' }, { id: 'asc' }],
    take: MAX_DISTRIBUTIONS,
  });
  const distributions = tasks.map((task) => ({
    taskId: task.id,
    title: task.title,
    // Required by the database for a task that is done.
    date: task.completedAt!,
    durationDays: task.durationDays,
    inputs: task.inputs,
    cost: task.stockMovements.reduce(
      (sum, { type, totalCost }) =>
        type === 'OUT' ? sum.plus(totalCost) : sum.minus(totalCost),
      laborCostOf(task.laborQuantity, task.laborUnitCost),
    ),
  }));
  const start = new Date(Date.parse(today()) - (COST_DAYS - 1) * DAY);
  return {
    ration: lines
      .filter((line) => line.herdId === herdId)
      .map(({ inputItem, quantityPerDay }) => ({
        item: inputItem,
        quantityPerDay,
        daysLeft: daysLeft(
          inputItem.quantityInStock,
          lines
            .filter(
              (line) => line.inputItemId === inputItem.id && eats(line.herdId),
            )
            .map((line) => line.quantityPerDay),
        ),
      })),
    fedUntil: fedUntil(distributions),
    distributions,
    monthCost: distributions
      .filter(({ date }) => date >= start)
      .reduce((sum, { cost }) => sum.plus(cost), new Prisma.Decimal(0)),
  };
}
