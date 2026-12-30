import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { conflict } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { isBlocking, refuseDar } from '../parcels/dar.js';
import { findParcel, lockParcel } from '../parcels/parcels.service.js';
import { isInPlace } from '../parcels/season-rules.js';
import type {
  HarvestsQueryDto,
  LotWithCrop,
  SaveHarvestDto,
} from './harvest.dto.js';
import { drawLotCode, readLotCode } from './lot-code.js';
import { PUBLIC_WORKS, type PublicLot } from './public-lot.dto.js';

const withCrop = {
  cropRotation: { include: { crop: true } },
} satisfies Prisma.HarvestLotInclude;

@Injectable()
export class HarvestsService {
  constructor(private readonly prisma: PrismaService) {}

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

  find(farmId: string, id: string): Promise<LotWithCrop> {
    return findLot(this.prisma, farmId, id);
  }

  /** For anyone who has the code. A perennial crop shows the works of its last year. */
  async findPublic(text: string): Promise<PublicLot> {
    const lotCode = readLotCode(text);
    const lot =
      lotCode &&
      (await this.prisma.harvestLot.findUnique({
        where: { lotCode },
        include: {
          ...withCrop,
          farm: { select: { name: true, region: true, type: true } },
        },
      }));
    if (!lot) {
      throw new NotFoundException({
        code: 'LOT_NOT_FOUND',
        message: 'No lot has this code',
      });
    }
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
      await tx.harvestLot.update({ where: { id }, data });
      return findLot(tx, farmId, id);
    });
  }

  /** For a lot declared by mistake. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { parcelId } = await findLot(tx, farmId, id);
      await lockParcel(tx, farmId, parcelId);
      await tx.harvestLot.deleteMany({ where: { id, farmId } });
    });
  }
}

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
