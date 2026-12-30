import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  type InputItem,
  Prisma,
  type StockMovement,
  type User,
} from '../generated/prisma/client.js';
import type {
  CreateStockItemDto,
  JournalMovement,
  RecordStockMovementDto,
  StockItemDetail,
  UpdateStockItemDto,
} from './stock.dto.js';
import { FIELD_REASONS, levelAfter, levelOf, totalOf } from './stock-level.js';

const JOURNAL_PAGE = 50;
/** By day, then as they were written down: a movement is often recorded days later. */
const latestFirst = [
  { date: 'desc' },
  { position: 'desc' },
] satisfies Prisma.StockMovementOrderByWithRelationInput[];
const withAuthor = {
  recordedBy: { select: { fullName: true } },
  task: { select: { id: true, title: true } },
} as const;

@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(farmId: string): Promise<InputItem[]> {
    return this.prisma.inputItem.findMany({
      where: { farmId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  find(farmId: string, id: string): Promise<StockItemDetail> {
    return readItem(this.prisma, farmId, id);
  }

  /** The movements of every item, a page at a time. `before` ends the previous page. */
  async readJournal(
    farmId: string,
    before?: number,
  ): Promise<{ movements: JournalMovement[]; next: number | null }> {
    // Undone since then: the journal starts again.
    const last =
      before === undefined
        ? null
        : await this.prisma.stockMovement.findFirst({
            where: { inputItem: { farmId }, position: before },
          });
    const movements = await this.prisma.stockMovement.findMany({
      where: {
        inputItem: { farmId },
        ...(last && {
          OR: [
            { date: { lt: last.date } },
            { date: last.date, position: { lt: last.position } },
          ],
        }),
      },
      include: {
        ...withAuthor,
        inputItem: { select: { id: true, name: true, unit: true } },
      },
      orderBy: latestFirst,
      take: JOURNAL_PAGE + 1,
    });
    const page = movements.slice(0, JOURNAL_PAGE);
    return {
      movements: page,
      next: movements.length > page.length ? page.at(-1)!.position : null,
    };
  }

  create(
    { id: userId }: User,
    farmId: string,
    { entry, ...values }: CreateStockItemDto,
  ): Promise<StockItemDetail> {
    return refuseSameName(
      this.prisma.$transaction(async (tx) => {
        const item = await tx.inputItem.create({ data: { ...values, farmId } });
        if (entry) {
          await writeMovement(tx, item, {
            type: 'IN',
            reason: 'INITIAL',
            date: new Date(entry.date),
            quantity: new Prisma.Decimal(entry.quantity),
            unitCost: new Prisma.Decimal(entry.unitCost),
            recordedById: userId,
          });
        }
        return readItem(tx, farmId, item.id);
      }),
    );
  }

  update(
    farmId: string,
    id: string,
    { ...values }: UpdateStockItemDto,
  ): Promise<StockItemDetail> {
    return refuseSameName(
      this.change(farmId, id, async (tx) => {
        await tx.inputItem.update({ where: { id }, data: values });
      }),
    );
  }

  /** An archived item keeps its journal, and no longer raises an alert. */
  async setArchived(
    farmId: string,
    id: string,
    isArchived: boolean,
  ): Promise<StockItemDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockItem(tx, farmId, id);
      await tx.inputItem.update({ where: { id }, data: { isArchived } });
      return readItem(tx, farmId, id);
    });
  }

  /** For an item created by mistake: never used, and in no ration. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockItem(tx, farmId, id);
      if (!(await isRemovable(tx, id))) {
        throw conflict('ITEM_IN_USE', 'This item has already been used');
      }
      await tx.stockMovement.deleteMany({ where: { inputItemId: id } });
      await tx.inputItem.delete({ where: { id } });
    });
  }

  record(
    { id: recordedById, role }: User,
    farmId: string,
    id: string,
    { reason, date, quantity, unitCost, notes }: RecordStockMovementDto,
  ): Promise<StockItemDetail> {
    if (role !== 'MANAGER' && !FIELD_REASONS.includes(reason)) {
      throw new ForbiddenException({
        code: 'ROLE_NOT_ALLOWED',
        message: 'A technician records uses and losses only',
      });
    }
    if ((reason === 'PURCHASE') !== (unitCost !== undefined)) {
      throw invalidField(
        'unitCost',
        'suitsReason',
        'unitCost is needed for a purchase, and only for a purchase',
      );
    }
    if (quantity === 0 && reason !== 'COUNT') {
      throw invalidField('quantity', 'isPositive', 'quantity must be above 0');
    }
    return this.change(farmId, id, async (tx, item) => {
      const gap =
        reason === 'COUNT'
          ? new Prisma.Decimal(quantity).minus(item.quantityInStock)
          : new Prisma.Decimal(reason === 'PURCHASE' ? quantity : -quantity);
      if (gap.isZero()) {
        throw invalidField(
          'quantity',
          'isDifferent',
          'The stock already has this quantity',
        );
      }
      await writeMovement(tx, item, {
        type: gap.isPositive() ? 'IN' : 'OUT',
        reason,
        date: new Date(date),
        quantity: gap.abs(),
        unitCost:
          unitCost === undefined ? item.unitCost : new Prisma.Decimal(unitCost),
        notes,
        recordedById,
      });
    });
  }

  /**
   * Takes back the last movement written down, whatever its day. An older one stays:
   * the price of those that follow was worked out from it.
   */
  undo(
    farmId: string,
    id: string,
    movementId: string,
  ): Promise<StockItemDetail> {
    return this.change(farmId, id, async (tx) => {
      const movements = await tx.stockMovement.findMany({
        where: { inputItemId: id },
        orderBy: { position: 'asc' },
      });
      const movement = movements.find(({ id }) => id === movementId);
      if (!movement) {
        throw new NotFoundException({
          code: 'STOCK_MOVEMENT_NOT_FOUND',
          message: 'This movement does not exist',
        });
      }
      if (movement !== movements.at(-1) || movement.taskId) {
        throw conflict(
          'STOCK_MOVEMENT_LOCKED',
          'Only the last movement recorded can be removed, and not the one of a task',
        );
      }
      await tx.stockMovement.delete({ where: { id: movementId } });
      const { quantity, unitCost } = levelOf(movements.slice(0, -1));
      await tx.inputItem.update({
        where: { id },
        data: { quantityInStock: quantity, unitCost },
      });
    });
  }

  /** Changes of the same item follow each other. An archived item does not change. */
  private change(
    farmId: string,
    id: string,
    write: (tx: Prisma.TransactionClient, item: InputItem) => Promise<void>,
  ): Promise<StockItemDetail> {
    return this.prisma.$transaction(async (tx) => {
      const item = await lockItem(tx, farmId, id);
      if (item.isArchived) {
        throw conflict('ITEM_ARCHIVED', 'An archived item cannot change');
      }
      await write(tx, item);
      return readItem(tx, farmId, id);
    });
  }
}

/** Two changes of one item cannot both read the same quantity. Reading does not wait. */
export async function lockItem(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<InputItem> {
  await client.$queryRaw`
    SELECT 1 FROM input_items
    WHERE id = ${id}::uuid AND farm_id = ${farmId}::uuid FOR NO KEY UPDATE`;
  return findItem(client, farmId, id);
}

/** The answer is the same for another farm: what it has is not revealed. */
async function findItem(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<InputItem> {
  const item = await client.inputItem.findFirst({ where: { id, farmId } });
  if (!item) {
    throw new NotFoundException({
      code: 'ITEM_NOT_FOUND',
      message: 'This item does not exist',
    });
  }
  return item;
}

/** One line in the journal, and the stock that follows. The item must be locked. */
export async function writeMovement(
  client: Prisma.TransactionClient,
  item: InputItem,
  movement: Pick<
    StockMovement,
    'type' | 'reason' | 'date' | 'quantity' | 'unitCost' | 'recordedById'
  > & { notes?: string | null; taskId?: string },
): Promise<void> {
  const { quantity, unitCost } = levelAfter(
    { quantity: item.quantityInStock, unitCost: item.unitCost },
    movement,
  );
  if (quantity.isNegative()) {
    throw conflict('NOT_ENOUGH_STOCK', 'The stock does not have this quantity');
  }
  await client.stockMovement.create({
    data: { ...movement, inputItemId: item.id, totalCost: totalOf(movement) },
  });
  await client.inputItem.update({
    where: { id: item.id },
    data: { quantityInStock: quantity, unitCost },
  });
}

async function isRemovable(
  client: Prisma.TransactionClient,
  id: string,
): Promise<boolean> {
  const use = await client.inputItem.findFirst({
    where: {
      id,
      OR: [
        { stockMovements: { some: { type: 'OUT' } } },
        { taskInputs: { some: {} } },
        { rationLines: { some: {} } },
      ],
    },
  });
  return !use;
}

async function readItem(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<StockItemDetail> {
  const item = await findItem(client, farmId, id);
  const movements = await client.stockMovement.findMany({
    where: { inputItemId: id },
    include: withAuthor,
    orderBy: latestFirst,
  });
  return { item, movements, isRemovable: await isRemovable(client, id) };
}

async function refuseSameName<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    throw conflict('ITEM_NAME_TAKEN', 'Another item already has this name');
  }
}
