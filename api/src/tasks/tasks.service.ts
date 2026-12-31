import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CARE_TYPES,
  findCareProblem,
  isCare,
} from '../animal-health/care-rules.js';
import { withdrawalEndOf } from '../animal-health/withdrawal.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  type Herd,
  type InputItem,
  Prisma,
  type TaskType,
  type User,
} from '../generated/prisma/client.js';
import { EXIT_TYPES, presentOn } from '../livestock/headcount.js';
import { findHerd, lockLivestock } from '../livestock/livestock-rules.js';
import { refuseDar } from '../parcels/dar.js';
import type { ParcelWithSeasons } from '../parcels/parcel.dto.js';
import { findParcel, lockParcel } from '../parcels/parcels.service.js';
import { today } from '../parcels/season.js';
import { isInPlace } from '../parcels/season-rules.js';
import { lockItem, writeMovement } from '../stock/stock.service.js';
import {
  type CompleteTaskDto,
  type RecordTaskDto,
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

type Work = Omit<CompleteTaskDto, 'completedOn' | 'nextOn'>;
/** What was written of the labor before. */
type PastLabor = Pick<TaskWithDetails, 'laborUnit' | 'laborUnitCost'>;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Those of a month, of a parcel or of a herd. Otherwise, all that remain to do. */
  findAll(
    farmId: string,
    { month, parcelId, herdId, isCare: caresOnly }: TasksQueryDto,
  ): Promise<TaskWithDetails[]> {
    const isHistory = Boolean(parcelId ?? herdId);
    return this.prisma.task.findMany({
      where: {
        farmId,
        parcelId,
        herdId,
        ...(caresOnly && { type: { in: CARE_TYPES } }),
        ...(month && { OR: inMonth(month) }),
        ...(!month &&
          !isHistory && { status: { in: ['TODO', 'IN_PROGRESS'] } }),
      },
      include: withDetails,
      orderBy: [{ scheduledDate: isHistory ? 'desc' : 'asc' }, { id: 'asc' }],
      // The health record of a herd is never cut.
      ...(isHistory && !month && !caresOnly && { take: MAX_HISTORY }),
    });
  }

  find(farmId: string, id: string): Promise<TaskWithDetails> {
    return findTask(this.prisma, farmId, id);
  }

  create(
    user: User,
    farmId: string,
    dto: SaveTaskDto,
  ): Promise<TaskWithDetails> {
    return this.prisma.$transaction(async (tx) => {
      const { inputs, animals, ...values } = await toPlan(
        tx,
        user,
        farmId,
        dto,
      );
      const { id } = await tx.task.create({
        data: {
          ...values,
          farmId,
          inputs: { create: inputs },
          animals: { create: animals },
        },
      });
      return findTask(tx, farmId, id);
    });
  }

  /** For a work that nobody had planned: written down and finished in one go. */
  record(
    user: User,
    farmId: string,
    { completedOn, nextOn, ...dto }: RecordTaskDto,
  ): Promise<TaskWithDetails> {
    return this.prisma.$transaction(async (tx) => {
      const { inputs, animals, ...values } = await toPlan(tx, user, farmId, {
        ...dto,
        scheduledDate: completedOn,
        // One that has left the farm since then can be chosen: finish() checks the day.
        animalIds: null,
      });
      const { id } = await tx.task.create({
        data: {
          ...values,
          farmId,
          inputs: { create: inputs },
          animals: { create: animals },
        },
      });
      const task = await findTask(tx, farmId, id);
      await finish(tx, user, task, { ...dto, completedOn, nextOn });
      return findTask(tx, farmId, id);
    });
  }

  update(
    user: User,
    farmId: string,
    id: string,
    dto: SaveTaskDto,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      const { inputs, animals, ...values } = await toPlan(
        tx,
        user,
        farmId,
        dto,
        task,
      );
      await tx.task.update({
        where: { id },
        data: {
          ...values,
          inputs: { deleteMany: {}, create: inputs },
          animals: { deleteMany: {}, create: animals },
        },
      });
    });
  }

  /** Also once the task is finished: a technician writes the hours without a price. */
  priceLabor(
    farmId: string,
    id: string,
    laborUnitCost: number,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, { laborQuantity }) => {
      if (!laborQuantity) throw conflict('NO_LABOR', 'This task has no labor');
      await tx.task.update({ where: { id }, data: { laborUnitCost } });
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
    user: User,
    farmId: string,
    id: string,
    dto: CompleteTaskDto,
  ): Promise<TaskWithDetails> {
    return this.change(farmId, id, async (tx, task) => {
      refuseClosed(task);
      await finish(tx, user, task, dto);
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
          assignedToId: await memberOrOwner(tx, farmId, task.assignedToId),
          completedAt: null,
          darEndDate: null,
          meatEndDate: null,
          milkEndDate: null,
          eggEndDate: null,
          cropRotationId: null,
        },
      });
      // Finishing it again asks for the date of its reminder again.
      await tx.task.deleteMany({
        where: {
          reminderOfId: id,
          status: 'TODO',
          stockMovements: { none: {} },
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

/** Everything that follows from a work that is done. The task must be locked, or new. */
async function finish(
  tx: Prisma.TransactionClient,
  user: User,
  { id, farmId, type, parcelId, herdId, ...task }: TaskWithDetails,
  { completedOn, nextOn = null, ...work }: CompleteTaskDto,
): Promise<void> {
  const { id: recordedById } = user;
  const date = new Date(completedOn);
  const parcel = parcelId ? await openParcel(tx, farmId, parcelId) : null;
  if (type === 'HARVEST' && parcel) await refuseDar(tx, parcel.id, date);
  // A sale of these animals waits, then finds the withdrawal period.
  const needsAnimals = isCare(type) || type === 'FEEDING';
  if (needsAnimals) await lockLivestock(tx, farmId);
  const herd = herdId ? await findHerd(tx, farmId, herdId) : null;
  const present =
    herd && needsAnimals ? await findTreated(tx, herd, work, date) : [];
  const treated = isCare(type) ? present : [];
  if (nextOn && (!isCare(type) || nextOn <= completedOn)) {
    throw invalidField(
      'nextOn',
      'isAfterCare',
      'nextOn must follow the day of a care',
    );
  }

  const items = await lockItems(tx, farmId, work.inputs);
  const { inputs, animals, ...values } = toWork(
    user,
    type,
    work,
    items,
    parcel,
    herd,
    task,
  );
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
  const { darDays, durationDays, meatDays, milkDays, eggDays } = values;
  const endAfter = (days: number | null) =>
    days === null ? null : withdrawalEndOf(date, durationDays ?? 1, days);
  await tx.task.update({
    where: { id },
    data: {
      ...values,
      status: 'COMPLETED',
      completedAt: date,
      darEndDate: darDays === null ? null : darEndOf(date, darDays),
      meatEndDate: endAfter(meatDays),
      milkEndDate: endAfter(milkDays),
      eggEndDate: endAfter(eggDays),
      cropRotationId: parcel && seasonOn(parcel, date),
      inputs: { deleteMany: {}, create: inputs },
      // Their withdrawal period follows them to another herd.
      animals: { deleteMany: {}, create: treated },
    },
  });
  if (nextOn) {
    await tx.task.create({
      data: {
        ...values,
        farmId,
        herdId,
        type,
        title: task.title,
        assignedToId: task.assignedToId,
        scheduledDate: new Date(nextOn),
        reminderOfId: id,
        notes: null,
        inputs: { create: inputs },
        animals: { create: animals },
      },
    });
  }
}

/**
 * The animals that received the care: those chosen, or everyone there on that day. An
 * animal that was already sold or dead is refused.
 */
async function findTreated(
  client: Prisma.TransactionClient,
  { id: herdId, tracking }: Herd,
  { animalIds }: Work,
  day: Date,
): Promise<{ animalId: string }[]> {
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  const isThere = (animalId?: string) =>
    presentOn(
      movements.filter((one) => !animalId || one.animalId === animalId),
      day,
    ) > 0;
  if (!isThere()) {
    throw conflict('NO_ANIMAL_ON_DAY', 'This herd had no animal on that day');
  }
  if (tracking === 'BATCH') return [];
  if (animalIds && !animalIds.every(isThere)) throw notInHerd();
  const everyone = new Set(movements.flatMap(({ animalId }) => animalId ?? []));
  return (animalIds ?? [...everyone].filter(isThere)).map((animalId) => ({
    animalId,
  }));
}

/** The animals chosen for a planned care are still in the herd. */
async function requireAnimals(
  client: Prisma.TransactionClient,
  { id: herdId, farmId }: Herd,
  animalIds: string[],
): Promise<void> {
  await lockLivestock(client, farmId);
  const count = await client.animal.count({
    where: {
      id: { in: animalIds },
      herdId,
      movements: { none: { type: { in: [...EXIT_TYPES] } } },
    },
  });
  if (count !== animalIds.length) throw notInHerd();
}

const notInHerd = () =>
  invalidField(
    'animalIds',
    'areInHerd',
    'The animals must be in this herd on that day',
  );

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
  user: User,
  farmId: string,
  dto: SaveTaskDto,
  past?: PastLabor,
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
  const herd = herdId ? await findHerd(client, farmId, herdId) : null;
  if (herd && work.animalIds) {
    await requireAnimals(client, herd, work.animalIds);
  }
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
    ...toWork(user, type, work, items, parcel, herd, past),
  };
}

function toWork(
  user: User,
  type: TaskType,
  { inputs, labor, waterVolumeM3 = null, darDays = null, ...work }: Work,
  items: Map<string, InputItem>,
  parcel: ParcelWithSeasons | null,
  herd: Herd | null,
  past?: PastLabor,
) {
  const { durationDays = null, dosage = null, withdrawal = null } = work;
  const { animalIds, notes = null } = work;
  const categories = [...items.values()].map(({ category }) => category);
  const problem =
    findWorkProblem(type, {
      categories,
      hasWater: waterVolumeM3 !== null,
      darDays,
    }) ??
    findCareProblem(type, herd?.species ?? null, {
      categories,
      durationDays,
      dosage,
      withdrawal,
    });
  if (problem) throw invalidField(problem.field, problem.rule, problem.message);
  if (animalIds && (!isCare(type) || herd?.tracking !== 'INDIVIDUAL')) {
    throw invalidField(
      'animalIds',
      'suitsTracking',
      'Animals are chosen for a care, in a herd followed one by one',
    );
  }
  return {
    notes,
    waterVolumeM3,
    darDays,
    durationDays,
    dosage,
    meatDays: withdrawal?.meatDays ?? null,
    milkDays: withdrawal?.milkDays ?? null,
    eggDays: withdrawal?.eggDays ?? null,
    animals: (animalIds ?? []).map((animalId) => ({ animalId })),
    ...toLabor(user, labor, past),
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

/**
 * The price of the labor is for the manager. A technician never loses the one already
 * written, unless the unit changes: the price of a day is not that of an hour.
 */
function toLabor({ role }: User, labor: Work['labor'], past?: PastLabor) {
  const unitCost = labor?.unitCost ?? null;
  if (role === 'MANAGER') {
    if (labor && unitCost === null) {
      throw invalidField(
        'labor.unitCost',
        'isNumber',
        'The manager gives the price of the labor',
      );
    }
    return {
      laborQuantity: labor?.quantity ?? null,
      laborUnit: labor?.unit ?? null,
      laborUnitCost: unitCost,
    };
  }
  if (unitCost !== null) {
    throw new ForbiddenException({
      code: 'ROLE_NOT_ALLOWED',
      message: 'Only the manager sets the price of the labor',
    });
  }
  const laborUnit = labor?.unit ?? past?.laborUnit ?? null;
  return {
    laborQuantity: labor?.quantity ?? null,
    laborUnit,
    laborUnitCost:
      laborUnit === past?.laborUnit ? (past?.laborUnitCost ?? null) : null,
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

const seasonOn = (
  { cropRotations }: ParcelWithSeasons,
  date: Date,
): string | null =>
  cropRotations.find((season) => isInPlace(season, date))?.id ?? null;

/** Whoever left the farm since then does not get an open task again. */
async function memberOrOwner(
  tx: Prisma.TransactionClient,
  farmId: string,
  userId: string,
): Promise<string> {
  const member = await tx.user.findFirst({ where: { id: userId, farmId } });
  if (member) return userId;
  const farm = await tx.farm.findUniqueOrThrow({ where: { id: farmId } });
  return farm.ownerId;
}
