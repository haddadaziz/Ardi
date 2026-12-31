import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Care, endOf } from '../animal-health/withdrawal.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  AnimalLot,
  Herd,
  Prisma,
  ProductionType,
  User,
} from '../generated/prisma/client.js';
import { presentOn } from '../livestock/headcount.js';
import { findHerd, lockLivestock } from '../livestock/livestock-rules.js';
import { productOf } from '../livestock/production-days.js';
import { toDay } from '../parcels/season.js';
import type {
  AnimalLotDetail,
  AnimalLotsQueryDto,
  LotWithdrawalDto,
  SaveAnimalLotDto,
} from './animal-lot.dto.js';
import { drawLotCode } from './lot-code.js';
import {
  caresOfLot,
  findBrokenCare,
  lastCare,
  type LotOfHerd,
  readHistory,
} from './lot-withdrawal.js';
import { PUBLIC_CARES, type PublicAnimalLot } from './public-lot.dto.js';

/** Beyond, nobody remembers which day an egg comes from. */
const MAX_DAYS = 31;
const DAY = 86_400_000;

type LotWithHerd = AnimalLot & { herd: Herd };

/** The lots of eggs and milk, declared from what a herd gave during some days. */
@Injectable()
export class AnimalLotsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The latest first. */
  async findAll(
    farmId: string,
    { herdId }: AnimalLotsQueryDto,
  ): Promise<AnimalLotDetail[]> {
    const lots = await this.prisma.animalLot.findMany({
      where: { farmId, herdId },
      include: { herd: true },
      orderBy: [{ lastDay: 'desc' }, { lotCode: 'asc' }],
    });
    return withBrokenWithdrawal(this.prisma, farmId, lots);
  }

  find(farmId: string, id: string): Promise<AnimalLotDetail> {
    return findLot(this.prisma, farmId, id);
  }

  /** For anyone who has the code, with the life of the herd during the year before. */
  async findPublic(lotCode: string): Promise<PublicAnimalLot | null> {
    const lot = await this.prisma.animalLot.findUnique({
      where: { lotCode },
      include: {
        herd: true,
        farm: { select: { name: true, region: true, type: true } },
      },
    });
    if (!lot) return null;
    const { farmId, herdId, type, lastDay } = lot;
    const yearBefore = new Date(lastDay);
    yearBefore.setUTCFullYear(yearBefore.getUTCFullYear() - 1);
    const works = await this.prisma.task.findMany({
      where: {
        herdId,
        status: 'COMPLETED',
        type: { in: [...PUBLIC_CARES] },
        completedAt: { gt: yearBefore, lte: lastDay },
      },
      select: { type: true, completedAt: true },
      orderBy: { completedAt: 'asc' },
    });
    const own = toLotOfHerd(lot);
    const history = await readHistory(this.prisma, farmId, [own], yearBefore);
    const broken = await findBrokenCare(this.prisma, own, history);
    // A care without any wait for this product says nothing to the buyer.
    const waited = caresOfLot(own, history, (care) => {
      const end = endOf(care, type);
      return end !== null && end > care.treatedOn && end > yearBefore;
    });
    const care = toWithdrawal(broken ?? lastCare(waited, type), type);
    return {
      ...lot,
      works,
      isRespected: !broken,
      treatment: care && { treatedOn: care.treatedOn, endDate: care.endDate },
    };
  }

  create(
    user: User,
    farmId: string,
    herdId: string,
    dto: SaveAnimalLotDto,
  ): Promise<AnimalLotDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      const herd = await findHerd(tx, farmId, herdId);
      const data = await toLot(tx, user, herd, dto);
      const { id } = await tx.animalLot.create({
        data: { ...data, farmId, herdId, lotCode: drawLotCode() },
      });
      return findLot(tx, farmId, id);
    });
  }

  /** One marked since as covered by a care can still receive its price. */
  update(
    user: User,
    farmId: string,
    id: string,
    dto: SaveAnimalLotDto,
  ): Promise<AnimalLotDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      const lot = await findLot(tx, farmId, id);
      const data = await toLot(tx, user, lot.herd, dto, lot);
      await tx.animalLot.update({ where: { id }, data });
      return findLot(tx, farmId, id);
    });
  }

  /** For a lot declared by mistake. */
  async remove(farmId: string, id: string): Promise<void> {
    const { count } = await this.prisma.animalLot.deleteMany({
      where: { id, farmId },
    });
    if (count === 0) throw notFound();
  }
}

const notFound = () =>
  new NotFoundException({
    code: 'ANIMAL_LOT_NOT_FOUND',
    message: 'This lot of eggs or milk does not exist',
  });

/** The answer is the same for another farm: what it has is not revealed. */
async function findLot(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<AnimalLotDetail> {
  const lot = await client.animalLot.findFirst({
    where: { id, farmId },
    include: { herd: true },
  });
  if (!lot) throw notFound();
  return (await withBrokenWithdrawal(client, farmId, [lot]))[0];
}

/** What the database keeps of a lot, once its days and the cares are checked. */
async function toLot(
  client: Prisma.TransactionClient,
  { role }: User,
  herd: Herd,
  dto: SaveAnimalLotDto,
  lot?: AnimalLot,
) {
  const { quantity, qualityGrade } = dto;
  const { estimatedPricePerUnit, actualPricePerUnit } = dto;
  const isManager = role === 'MANAGER';
  if (!isManager && (estimatedPricePerUnit ?? actualPricePerUnit) != null) {
    throw new ForbiddenException({
      code: 'ROLE_NOT_ALLOWED',
      message: 'Only the manager sets the price of a lot',
    });
  }
  const type = productOf(herd.species);
  const firstDay = new Date(dto.firstDay);
  const lastDay = new Date(dto.lastDay);
  if (lastDay < firstDay) {
    throw invalidField(
      'lastDay',
      'isAfter',
      'The last day is before the first',
    );
  }
  if (+lastDay - +firstDay >= MAX_DAYS * DAY) {
    throw invalidField('firstDay', 'isRecent', 'A lot covers a month at most');
  }
  if (type === 'EGG' && !Number.isInteger(quantity)) {
    throw invalidField('quantity', 'isInt', 'Eggs are counted one by one');
  }
  const isMoved =
    +firstDay !== lot?.firstDay.getTime() ||
    +lastDay !== lot.lastDay.getTime() ||
    quantity > lot.quantity.toNumber();
  if (isMoved) {
    await requireAnimals(client, herd.id, [firstDay, lastDay]);
    await refuseBrokenLot(client, {
      id: lot?.id,
      herd,
      type,
      firstDay,
      lastDay,
      quantity,
    });
  }
  return {
    type,
    firstDay,
    lastDay,
    quantity,
    qualityGrade,
    // Those already written stay when a technician corrects the lot.
    ...(isManager && {
      estimatedPricePerUnit: estimatedPricePerUnit ?? null,
      actualPricePerUnit: actualPricePerUnit ?? null,
    }),
  };
}

async function requireAnimals(
  client: Prisma.TransactionClient,
  herdId: string,
  days: Date[],
): Promise<void> {
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  if (days.some((day) => presentOn(movements, day) === 0)) {
    throw conflict('NO_ANIMAL_ON_DAY', 'This herd had no animal on that day');
  }
}

async function refuseBrokenLot(
  client: Prisma.TransactionClient,
  lot: LotOfHerd,
): Promise<void> {
  const { herd, type } = lot;
  const history = await readHistory(client, herd.farmId, [lot]);
  const care = await findBrokenCare(client, lot, history);
  if (!care) return;
  const end = toDay(endOf(care, type)!);
  throw herd.tracking === 'BATCH'
    ? conflict('WITHDRAWAL_ACTIVE', `The withdrawal period ends on ${end}`)
    : conflict(
        'MILK_WITHHELD',
        'Some animals were treated: the lot is larger than the milk of the others',
      );
}

/**
 * A care written down late can cover a lot already declared. It did happen, so it is not
 * refused: the lot tells it instead.
 */
async function withBrokenWithdrawal(
  client: Prisma.TransactionClient,
  farmId: string,
  lots: LotWithHerd[],
): Promise<AnimalLotDetail[]> {
  const history = await readHistory(client, farmId, lots.map(toLotOfHerd));
  const details: AnimalLotDetail[] = [];
  for (const lot of lots) {
    const care = await findBrokenCare(client, toLotOfHerd(lot), history);
    details.push({ ...lot, brokenWithdrawal: toWithdrawal(care, lot.type) });
  }
  return details;
}

const toLotOfHerd = ({ quantity, ...lot }: LotWithHerd): LotOfHerd => ({
  ...lot,
  quantity: quantity.toNumber(),
});

const toWithdrawal = (
  care: Care | undefined,
  type: ProductionType,
): LotWithdrawalDto | null =>
  care
    ? {
        taskId: care.id,
        title: care.title,
        treatedOn: toDay(care.treatedOn),
        endDate: toDay(endOf(care, type)!),
      }
    : null;
