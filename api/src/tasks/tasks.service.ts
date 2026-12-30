import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  type InputItem,
  Prisma,
  type TaskType,
  type User,
} from '../generated/prisma/client.js';
import { findHerd } from '../livestock/livestock-rules.js';
import type { ParcelWithSeasons } from '../parcels/parcel.dto.js';
import { findParcel, lockParcel } from '../parcels/parcels.service.js';
import { today } from '../parcels/season.js';
import { lockItem, writeMovement } from '../stock/stock.service.js';
import {
  type CompleteTaskDto,
  type SaveTaskDto,
  type TasksQueryDto,
  type TaskWithDetails,
  usesOf,
  withDetails,
} from './task.dto.js';
import {
  darEndOf,
  dosePerHectare,
  findWorkProblem,
  suitsTarget,
} from './task-rules.js';

const MAX_HISTORY = 100;

type Work = Omit<CompleteTaskDto, 'completedOn'>;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Those of a month, of a parcel or of a herd. Otherwise, all that remain to do. */
  findAll(
    farmId: string,
    { month, parcelId, herdId }: TasksQueryDto,
  ): Promise<TaskWithDetails[]> {
    const isHistory = Boolean(parcelId ?? herdId);
    return this.prisma.task.findMany({
      where: {
        farmId,
        parcelId,
        herdId,
        ...(month && { OR: inMonth(month) }),
        ...(!month &&
          !isHistory && { status: { in: ['TODO', 'IN_PROGRESS'] } }),
      },
      include: withDetails,
      orderBy: [{ scheduledDate: isHistory ? 'desc' : 'asc' }, { id: 'asc' }],
      ...(isHistory && !month && { take: MAX_HISTORY }),
    });
  }

  find(farmId: string, id: string): Promise<TaskWithDetails> {
    return findTask(this.prisma, farmId, id);
  }

  create(farmId: string, dto: SaveTaskDto): Promise<TaskWithDetails> {
    return this.prisma.$transaction(async (tx) => {
      const { inputs, ...values } = await toPlan(tx, farmId, dto);
      const { id } = await tx.task.create({
        data: { ...values, farmId, inputs: { create: inputs } },
      });
      return findTask(tx, farmId, id);
    });
  }

  update(
    farmId: string,
    id: string,
    dto: SaveTaskDto,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      const { inputs, ...values } = await toPlan(tx, farmId, dto);
      await tx.task.update({
        where: { id },
        data: { ...values, inputs: { deleteMany: {}, create: inputs } },
      });
    });
  }

  start(farmId: string, id: string): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      await tx.task.update({ where: { id }, data: { status: 'IN_PROGRESS' } });
    });
  }

  cancel(farmId: string, id: string): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      await tx.task.update({ where: { id }, data: { status: 'CANCELLED' } });
    });
  }

  /**
   * Writes down what was really done, and takes it from the stock. If one item is
   * missing, nothing is written at all.
   */
  complete(
    { id: recordedById }: User,
    farmId: string,
    id: string,
    { completedOn, ...work }: CompleteTaskDto,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      const { type, parcelId } = task;
      const date = new Date(completedOn);
      const parcel = parcelId ? await openParcel(tx, farmId, parcelId) : null;
      if (type === 'HARVEST' && parcel) await refuseDar(tx, parcel.id, date);

      const items = await lockItems(tx, farmId, work.inputs);
      const { inputs, ...values } = toWork(type, work, items, parcel);
      for (const { inputItemId, quantity } of inputs) {
        const item = items.get(inputItemId)!;
        await writeMovement(tx, item, {
          type: 'OUT',
          reason: 'USE',
          date,
          quantity,
          unitCost: item.unitCost,
          recordedById,
          taskId: id,
        });
      }
      await tx.task.update({
        where: { id },
        data: {
          ...values,
          status: 'COMPLETED',
          completedAt: date,
          darEndDate:
            values.darDays === null ? null : darEndOf(date, values.darDays),
          cropRotationId: parcel && seasonOn(parcel, date),
          inputs: { deleteMany: {}, create: inputs },
        },
      });
    });
  }

  /** For a mistake. What a finished task took goes back in stock, at the same price. */
  reopen(
    { id: recordedById, role }: User,
    farmId: string,
    id: string,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      const { status } = task;
      if (status === 'TODO' || status === 'IN_PROGRESS') {
        throw conflict('TASK_OPEN', 'This task is not closed');
      }
      const isDone = status === 'COMPLETED';
      if (isDone && role !== 'MANAGER') {
        throw new ForbiddenException({
          code: 'ROLE_NOT_ALLOWED',
          message: 'Only the manager reopens a finished task',
        });
      }
      for (const use of inLockOrder(usesOf(task))) {
        const item = await lockItem(tx, farmId, use.inputItemId);
        await writeMovement(tx, item, {
          type: 'IN',
          reason: 'RETURN',
          date: new Date(today()),
          quantity: use.quantity,
          unitCost: use.unitCost,
          recordedById,
          taskId: id,
        });
      }
      await tx.task.update({
        where: { id },
        data: {
          status: isDone ? 'IN_PROGRESS' : 'TODO',
          completedAt: null,
          darEndDate: null,
          cropRotationId: null,
        },
      });
    });
  }

  /** For a task created by mistake. One that moved the stock stays in its journal. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockTask(tx, farmId, id);
      const movement = await tx.stockMovement.findFirst({
        where: { taskId: id },
      });
      const { status } = await findTask(tx, farmId, id);
      if (movement || status === 'COMPLETED') {
        throw conflict('TASK_IN_USE', 'This task was done, or moved the stock');
      }
      await tx.task.delete({ where: { id } });
    });
  }

  /** Two validations of one task follow each other: the second finds it closed. */
  private change(
    farmId: string,
    id: string,
    write: (
      tx: Prisma.TransactionClient,
      task: TaskWithDetails,
    ) => Promise<void>,
  ): Promise<TaskWithDetails> {
    return this.prisma.$transaction(async (tx) => {
      await lockTask(tx, farmId, id);
      await write(tx, await findTask(tx, farmId, id));
      return findTask(tx, farmId, id);
    });
  }
}

/** The day it was done counts, or the day it is planned until then. */
function inMonth(month: string): Prisma.TaskWhereInput[] {
  const first = new Date(`${month}-01`);
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const range = { gte: first, lt: next };
  return [{ completedAt: range }, { completedAt: null, scheduledDate: range }];
}

const lockTask = (
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
) => client.$queryRaw`
  SELECT 1 FROM tasks WHERE id = ${id}::uuid AND farm_id = ${farmId}::uuid FOR UPDATE`;

/** The answer is the same for another farm: what it has is not revealed. */
async function findTask(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<TaskWithDetails> {
  const task = await client.task.findFirst({
    where: { id, farmId },
    include: withDetails,
  });
  if (!task) {
    throw new NotFoundException({
      code: 'TASK_NOT_FOUND',
      message: 'This task does not exist',
    });
  }
  return task;
}

function refuseClosed({ status }: TaskWithDetails): void {
  if (status === 'COMPLETED' || status === 'CANCELLED') {
    throw conflict('TASK_CLOSED', 'This task is finished or cancelled');
  }
}

async function openParcel(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<ParcelWithSeasons> {
  await lockParcel(client, farmId, id);
  return findParcel(client, farmId, id);
}

/** What the database keeps of a planned task, once everything in it is checked. */
async function toPlan(
  client: Prisma.TransactionClient,
  farmId: string,
  dto: SaveTaskDto,
) {
  const { title, type, scheduledDate, assignedToId, ...rest } = dto;
  const { parcelId = null, herdId = null, ...work } = rest;
  if ((parcelId === null) === (herdId === null)) {
    throw invalidField(
      'parcelId',
      'isOneTarget',
      'A task is about a parcel or a herd, and not both',
    );
  }
  if (!suitsTarget(type, herdId !== null)) {
    throw invalidField('type', 'suitsTarget', 'This work is done elsewhere');
  }
  const parcel = parcelId ? await openParcel(client, farmId, parcelId) : null;
  if (herdId) await findHerd(client, farmId, herdId);
  const member = await client.user.findFirst({
    where: { id: assignedToId, farmId },
  });
  if (!member) {
    throw invalidField(
      'assignedToId',
      'isMember',
      'assignedToId must be a member of the farm',
    );
  }
  const items = await lockItems(client, farmId, work.inputs);
  return {
    title,
    type,
    parcelId,
    herdId,
    assignedToId,
    scheduledDate: new Date(scheduledDate),
    ...toWork(type, work, items, parcel),
  };
}

function toWork(
  type: TaskType,
  { inputs, labor, waterVolumeM3 = null, darDays = null, notes = null }: Work,
  items: Map<string, InputItem>,
  parcel: ParcelWithSeasons | null,
) {
  const problem = findWorkProblem(type, {
    categories: [...items.values()].map(({ category }) => category),
    hasWater: waterVolumeM3 !== null,
    darDays,
  });
  if (problem) throw invalidField(problem.field, problem.rule, problem.message);
  return {
    notes,
    waterVolumeM3,
    darDays,
    laborQuantity: labor?.quantity ?? null,
    laborUnit: labor?.unit ?? null,
    laborUnitCost: labor?.unitCost ?? null,
    inputs: inputs.map((input) => {
      const quantity = new Prisma.Decimal(input.quantity);
      return {
        inputItemId: input.itemId,
        quantity,
        dosePerHectare: parcel && dosePerHectare(quantity, parcel.areaHectares),
      };
    }),
  };
}

/** Always in the same order, so that two tasks never wait for each other. */
const inLockOrder = <T extends { inputItemId: string }>(rows: T[]): T[] =>
  rows.toSorted((a, b) => (a.inputItemId < b.inputItemId ? -1 : 1));

async function lockItems(
  client: Prisma.TransactionClient,
  farmId: string,
  inputs: Work['inputs'],
): Promise<Map<string, InputItem>> {
  const items = new Map<string, InputItem>();
  const rows = inputs.map(({ itemId }) => ({ inputItemId: itemId }));
  for (const { inputItemId } of inLockOrder(rows)) {
    const item = await lockItem(client, farmId, inputItemId);
    if (item.isArchived) {
      throw conflict('ITEM_ARCHIVED', 'An archived item cannot be used');
    }
    items.set(inputItemId, item);
  }
  return items;
}

/** The parcel must be locked before, so that a treatment cannot slip in. */
async function refuseDar(
  client: Prisma.TransactionClient,
  parcelId: string,
  date: Date,
): Promise<void> {
  const treatment = await client.task.findFirst({
    where: {
      parcelId,
      status: 'COMPLETED',
      completedAt: { lte: date },
      darEndDate: { gt: date },
    },
  });
  if (treatment) {
    throw conflict('DAR_ACTIVE', 'The pre-harvest interval is not over');
  }
}

const seasonOn = (
  { cropRotations }: ParcelWithSeasons,
  date: Date,
): string | null =>
  cropRotations.find(
    ({ sowingDate, endDate }) =>
      sowingDate <= date && (!endDate || endDate >= date),
  )?.id ?? null;
