import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hectaresOf, type Polygon } from '../common/geo/polygon.js';
import { isForeignKeyError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Crop, Prisma } from '../generated/prisma/client.js';
import { blocksHarvestOn } from './dar.js';
import type {
  ActiveCropDto,
  CreateParcelDto,
  ParcelWithSeasons,
  UpdateParcelDto,
} from './parcel.dto.js';
import { today } from './season.js';
import { refuseOverlap, toSeason } from './season-rules.js';

const withSeasons = () =>
  ({
    cropRotations: { include: { crop: true }, orderBy: { sowingDate: 'desc' } },
    soilAnalyses: { orderBy: { analysisDate: 'desc' }, take: 1 },
    issues: {
      where: { resolvedOn: null },
      orderBy: [{ severity: 'desc' }, { observedOn: 'desc' }],
    },
    // The one that blocks the harvest the longest, today.
    tasks: {
      where: blocksHarvestOn(new Date(today())),
      orderBy: { darEndDate: 'desc' },
      take: 1,
    },
  }) satisfies Prisma.ParcelInclude;

@Injectable()
export class ParcelsService {
  constructor(private readonly prisma: PrismaService) {}

  findCrops(): Promise<Crop[]> {
    return this.prisma.crop.findMany({ orderBy: { name: 'asc' } });
  }

  findAll(farmId: string): Promise<ParcelWithSeasons[]> {
    return this.prisma.parcel.findMany({
      where: { farmId },
      include: withSeasons(),
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  find(farmId: string, id: string): Promise<ParcelWithSeasons> {
    return findParcel(this.prisma, farmId, id);
  }

  create(farmId: string, dto: CreateParcelDto): Promise<ParcelWithSeasons> {
    const { name, soilType, irrigationSystem, polygon, crop } = dto;
    return this.prisma.$transaction(async (tx) => {
      const { id } = await tx.parcel.create({
        data: {
          farmId,
          name,
          soilType,
          irrigationSystem,
          ...toShape(polygon),
        },
      });
      if (crop) await setCrop(tx, id, crop);
      return findParcel(tx, farmId, id);
    });
  }

  /** Corrects the parcel. An archived one keeps its history as it is. */
  async update(
    farmId: string,
    id: string,
    dto: UpdateParcelDto,
  ): Promise<ParcelWithSeasons> {
    const { name, soilType, irrigationSystem, polygon, crop } = dto;
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockParcel(tx, farmId, id);
        await tx.parcel.update({
          where: { id },
          data: {
            name,
            soilType,
            irrigationSystem,
            ...(polygon && toShape(polygon)),
          },
        });
        if (crop) await setCrop(tx, id, crop);
        if (crop === null) {
          await tx.cropRotation.deleteMany({
            where: { parcelId: id, endDate: null },
          });
        }
        return findParcel(tx, farmId, id);
      });
    } catch (error) {
      if (isForeignKeyError(error)) throw cropInUse();
      throw error;
    }
  }

  /** Hides the parcel without losing anything, or brings it back. */
  async setArchived(
    farmId: string,
    id: string,
    isArchived: boolean,
  ): Promise<ParcelWithSeasons> {
    await this.prisma.parcel.updateMany({
      where: { id, farmId },
      data: { isArchived },
    });
    return this.find(farmId, id);
  }
}

/** Also the answer for the parcel of another farm: its existence is not revealed. */
export async function findParcel(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<ParcelWithSeasons> {
  const parcel = await client.parcel.findFirst({
    where: { id, farmId },
    include: withSeasons(),
  });
  if (!parcel) {
    throw new NotFoundException({
      code: 'PARCEL_NOT_FOUND',
      message: 'This parcel does not exist',
    });
  }
  return parcel;
}

/**
 * Makes two changes of the same parcel follow each other. An archived parcel keeps
 * its history as it is.
 */
export async function lockParcel(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<void> {
  await client.$queryRaw`
    SELECT 1 FROM parcels WHERE id = ${id}::uuid AND farm_id = ${farmId}::uuid FOR UPDATE`;
  const { isArchived } = await findParcel(client, farmId, id);
  if (isArchived) {
    throw new ConflictException({
      code: 'PARCEL_ARCHIVED',
      message: 'An archived parcel cannot be changed',
    });
  }
}

export const cropInUse = () =>
  new ConflictException({
    code: 'CROP_IN_USE',
    message: 'Tasks or harvests are attached to this crop',
  });

/** Starts the season in progress, or corrects it. A next season closes it instead. */
async function setCrop(
  client: Prisma.TransactionClient,
  parcelId: string,
  crop: ActiveCropDto,
): Promise<void> {
  const data = await toSeason(client, crop, 'crop.code');
  const current = await client.cropRotation.findFirst({
    where: { parcelId, endDate: null },
  });
  await refuseOverlap(client, parcelId, data, current?.id);
  if (current) {
    await client.cropRotation.update({ where: { id: current.id }, data });
  } else {
    await client.cropRotation.create({ data: { parcelId, ...data } });
  }
}

/** The area always comes from the outline, never from the request. */
const toShape = (polygon: Polygon) => ({
  polygonGeoJson: polygon,
  areaHectares: hectaresOf(polygon),
});
