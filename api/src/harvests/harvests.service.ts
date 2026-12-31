import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AnalyticsService } from '../analytics/analytics.service.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma, type User } from '../generated/prisma/client.js';
import { isBlocking, refuseDar } from '../parcels/dar.js';
import { findParcel, lockParcel } from '../parcels/parcels.service.js';
import {
  openItem,
  refuseSameName,
  writeMovement,
} from '../stock/stock.service.js';
import { isInPlace } from '../parcels/season-rules.js';
import type {
  HarvestsQueryDto,
  LotDetail,
  LotWithCrop,
  SaveHarvestDto,
  StockHarvestDto,
} from './harvest.dto.js';
import { valueOf } from './lot-value.js';
import { drawLotCode } from './lot-code.js';
import { PUBLIC_WORKS, type PublicLot } from './public-lot.dto.js';

const withCrop = {
  cropRotation: { include: { crop: true } },
  stockEntries: {
    include: { inputItem: { select: { id: true, name: true, unit: true } } },
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.HarvestLotInclude;

@Injectable()
export class HarvestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
  ) {}

  /** The latest first. */
  async findAll(
    farmId: string,
    { parcelId }: HarvestsQueryDto,
  ): Promise<LotWithCrop[]> {
    const lots = await this.prisma.harvestLot.findMany({
      where: { farmId, parcelId },
      include: withCrop,
      orderBy: [{ harvestDate: 'desc' }, { lotCode: 'asc' }],
    });
    return withBrokenDar(this.prisma, lots);
  }

  async find(farmId: string, id: string): Promise<LotDetail> {
    return this.withCost(this.prisma, await findLot(this.prisma, farmId, id));
  }

  /** For anyone who has the code. A perennial crop shows the works of its last year. */
  async findPublic(lotCode: string): Promise<PublicLot | null> {
    const lot = await this.prisma.harvestLot.findUnique({
      where: { lotCode },
      include: {
        ...withCrop,
        farm: { select: { name: true, region: true, type: true } },
      },
    });
    if (!lot) return null;
    const yearBefore = new Date(lot.harvestDate);
    yearBefore.setUTCFullYear(yearBefore.getUTCFullYear() - 1);
    const works = await this.prisma.task.findMany({
      where: {
        cropRotationId: lot.cropRotationId,
        status: 'COMPLETED',
        type: { in: [...PUBLIC_WORKS] },
        completedAt: { gt: yearBefore, lte: lot.harvestDate },
      },
      select: { type: true, completedAt: true, darEndDate: true },
      orderBy: { completedAt: 'asc' },
    });
    const [{ brokenDar }] = await withBrokenDar(this.prisma, [lot]);
    return { ...lot, brokenDar, works };
  }

  create(
    user: User,
    farmId: string,
    parcelId: string,
    dto: SaveHarvestDto,
  ): Promise<LotWithCrop> {
    return this.prisma.$transaction(async (tx) => {
      const values = await toLot(tx, user, farmId, parcelId, dto);
      const { id } = await tx.harvestLot.create({
        data: { ...values, farmId, parcelId, lotCode: drawLotCode() },
      });
      return findLot(tx, farmId, id);
    });
  }

  /** A lot cannot move to a blocked day. One marked since can still receive its price. */
  update(
    user: User,
    farmId: string,
    id: string,
    dto: SaveHarvestDto,
  ): Promise<LotWithCrop> {
    return this.prisma.$transaction(async (tx) => {
      const { parcelId } = await findLot(tx, farmId, id);
      await lockParcel(tx, farmId, parcelId);
      // Read again: it may have changed while someone else had the parcel.
      const lot = await findLot(tx, farmId, id);
      const data = await toLot(tx, user, farmId, parcelId, dto, lot);
      const { stockedKg } = valueOf(lot);
      if (
        stockedKg.greaterThan(dto.quantityKg) ||
        lot.stockEntries.some(({ date }) => date < data.harvestDate)
      ) {
        throw inStock();
      }
      await tx.harvestLot.update({ where: { id }, data });
      return findLot(tx, farmId, id);
    });
  }

  /** For a lot declared by mistake. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { parcelId } = await findLot(tx, farmId, id);
      await lockParcel(tx, farmId, parcelId);
      const entry = await tx.stockMovement.findFirst({
        where: { harvestLotId: id },
      });
      if (entry) throw inStock();
      await tx.harvestLot.deleteMany({ where: { id, farmId } });
    });
  }

  /** Keeps a part of a lot, or all of it, to feed the herds. */
  stock(
    user: User,
    farmId: string,
    id: string,
    { quantityKg, itemQuantity, costPerKg, date, ...dto }: StockHarvestDto,
  ): Promise<LotDetail> {
    if (user.role !== 'MANAGER' && costPerKg != null) {
      throw new ForbiddenException({
        code: 'ROLE_NOT_ALLOWED',
        message: 'Only the manager gives a value to the harvest',
      });
    }
    return refuseSameName(
      this.prisma.$transaction(async (tx) => {
        const { parcelId } = await findLot(tx, farmId, id);
        await lockParcel(tx, farmId, parcelId);
        // Read again: it may have changed while someone else had the parcel.
        const lot = await findLot(tx, farmId, id);
        if (new Date(date) < lot.harvestDate) {
          throw invalidField(
            'date',
            'isAfterHarvest',
            'The lot was not harvested yet on that day',
          );
        }
        const left = lot.quantityKg.minus(valueOf(lot).stockedKg);
        if (left.lessThan(quantityKg)) {
          throw conflict('NOT_ENOUGH_HARVEST', 'The lot has less than that');
        }
        const item = await openItem(tx, user, farmId, dto, 'FEED');
        if ((item.unit === 'KG') !== (itemQuantity === undefined)) {
          throw invalidField(
            'itemQuantity',
            'suitsUnit',
            'itemQuantity is needed for an item that is not counted in kilos, and only for it',
          );
        }
        const perKg = costPerKg ?? (await this.withCost(tx, lot)).costPerKg;
        const quantity = new Prisma.Decimal(itemQuantity ?? quantityKg);
        await writeMovement(tx, item, {
          type: 'IN',
          reason: 'HARVEST',
          date: new Date(date),
          quantity,
          unitCost: new Prisma.Decimal(perKg ?? 0)
            .times(quantityKg)
            .dividedBy(quantity)
            .toDecimalPlaces(UNIT_COST_DECIMALS),
          notes: dto.notes,
          harvestLotId: id,
          harvestKg: new Prisma.Decimal(quantityKg),
          recordedById: user.id,
        });
        return this.withCost(tx, await findLot(tx, farmId, id));
      }),
    );
  }

  private async withCost(
    client: Prisma.TransactionClient,
    lot: LotWithCrop,
  ): Promise<LotDetail> {
    return { lot, costPerKg: await this.analytics.findCostPerKg(client, lot) };
  }
}

const UNIT_COST_DECIMALS = 4;

const inStock = () =>
  conflict(
    'LOT_IN_STOCK',
    'A part of this lot is in stock: its entry must be removed first',
  );

/** The answer is the same for another farm: what it has is not revealed. */
async function findLot(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<LotWithCrop> {
  const lot = await client.harvestLot.findFirst({
    where: { id, farmId },
    include: withCrop,
  });
  if (!lot) {
    throw new NotFoundException({
      code: 'HARVEST_NOT_FOUND',
      message: 'This harvest lot does not exist',
    });
  }
  return (await withBrokenDar(client, [lot]))[0];
}

/** What the database keeps of a lot, once its parcel, its crop and the DAR are checked. */
async function toLot(
  client: Prisma.TransactionClient,
  { role }: User,
  farmId: string,
  parcelId: string,
  dto: SaveHarvestDto,
  lot?: LotWithCrop,
) {
  const { quantityKg, qualityGrade } = dto;
  const { estimatedPricePerKg, actualPricePerKg } = dto;
  const isManager = role === 'MANAGER';
  if (!isManager && (estimatedPricePerKg ?? actualPricePerKg) != null) {
    throw new ForbiddenException({
      code: 'ROLE_NOT_ALLOWED',
      message: 'Only the manager sets the price of a lot',
    });
  }
  const harvestDate = new Date(dto.harvestDate);
  await lockParcel(client, farmId, parcelId);
  if (lot?.harvestDate.getTime() !== harvestDate.getTime()) {
    await refuseDar(client, parcelId, harvestDate);
  }
  const { cropRotations } = await findParcel(client, farmId, parcelId);
  // On a day shared by two crops, what is harvested is the one that ends.
  const season = cropRotations.findLast((season) =>
    isInPlace(season, harvestDate),
  );
  if (!season) {
    throw conflict(
      'NO_CROP_ON_DAY',
      'There was no crop on the parcel that day',
    );
  }
  return {
    cropRotationId: season.id,
    harvestDate,
    quantityKg,
    qualityGrade,
    // Those already written stay when a technician corrects the lot.
    ...(isManager && {
      estimatedPricePerKg: estimatedPricePerKg ?? null,
      actualPricePerKg: actualPricePerKg ?? null,
    }),
  };
}

/**
 * A treatment written down late can cover a harvest already declared. It did happen, so
 * it is not refused: the lot tells it instead.
 */
async function withBrokenDar(
  client: Prisma.TransactionClient,
  lots: LotWithCrop[],
): Promise<LotWithCrop[]> {
  const treatments = await client.task.findMany({
    where: {
      parcelId: { in: [...new Set(lots.map(({ parcelId }) => parcelId))] },
      status: 'COMPLETED',
      darDays: { gt: 0 },
    },
    orderBy: { darEndDate: 'desc' },
  });
  return lots.map((lot) => ({
    ...lot,
    brokenDar: treatments.find(
      (treatment) =>
        treatment.parcelId === lot.parcelId &&
        isBlocking(treatment, lot.harvestDate),
    ),
  }));
}
