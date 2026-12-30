import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hectaresOf, type Polygon } from '../common/geo/polygon.js';
import { isForeignKeyError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Crop, Prisma } from '../generated/prisma/client.js';
import type {
  ActiveCropDto,
  CreateParcelDto,
  ParcelWithCrop,
  UpdateParcelDto,
} from './parcel.dto.js';
import { seasonOf } from './season.js';

const withCurrentCrop = {
  cropRotations: { where: { endDate: null }, include: { crop: true } },
} satisfies Prisma.ParcelInclude;

@Injectable()
export class ParcelsService {
  constructor(private readonly prisma: PrismaService) {}

  findCrops(): Promise<Crop[]> {
    return this.prisma.crop.findMany({ orderBy: { name: 'asc' } });
  }

  findAll(farmId: string): Promise<ParcelWithCrop[]> {
    return this.prisma.parcel.findMany({
      where: { farmId },
      include: withCurrentCrop,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  find(farmId: string, id: string): Promise<ParcelWithCrop> {
    return findParcel(this.prisma, farmId, id);
  }

  create(farmId: string, dto: CreateParcelDto): Promise<ParcelWithCrop> {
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
  ): Promise<ParcelWithCrop> {
    const { name, soilType, irrigationSystem, polygon, crop } = dto;
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Written first: it locks the parcel, so two corrections follow each other.
        const { count } = await tx.parcel.updateMany({
          where: { id, farmId, isArchived: false },
          data: {
            name,
            soilType,
            irrigationSystem,
            ...(polygon && toShape(polygon)),
          },
        });
        if (count === 0) {
          await findParcel(tx, farmId, id);
          throw new ConflictException({
            code: 'PARCEL_ARCHIVED',
            message: 'An archived parcel cannot be changed',
          });
        }
        if (crop) await setCrop(tx, id, crop);
        if (crop === null) {
          await tx.cropRotation.deleteMany({
            where: { parcelId: id, endDate: null },
          });
        }
        return findParcel(tx, farmId, id);
      });
    } catch (error) {
      if (isForeignKeyError(error)) {
        throw new ConflictException({
          code: 'CROP_IN_USE',
          message: 'Tasks or harvests are attached to this crop',
        });
      }
      throw error;
    }
  }

  /** Hides the parcel without losing anything, or brings it back. */
  async setArchived(
    farmId: string,
    id: string,
    isArchived: boolean,
  ): Promise<ParcelWithCrop> {
    await this.prisma.parcel.updateMany({
      where: { id, farmId },
      data: { isArchived },
    });
    return this.find(farmId, id);
  }
}

/** Also the answer for the parcel of another farm: its existence is not revealed. */
async function findParcel(
  client: Prisma.TransactionClient,
  farmId: string,
  id: string,
): Promise<ParcelWithCrop> {
  const parcel = await client.parcel.findFirst({
    where: { id, farmId },
    include: withCurrentCrop,
  });
  if (!parcel) {
    throw new NotFoundException({
      code: 'PARCEL_NOT_FOUND',
      message: 'This parcel does not exist',
    });
  }
  return parcel;
}

/** Starts the season in progress, or corrects it. A new season will close it instead. */
async function setCrop(
  client: Prisma.TransactionClient,
  parcelId: string,
  { code, sowingDate }: ActiveCropDto,
): Promise<void> {
  const crop = await client.crop.findUnique({ where: { code } });
  if (!crop) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      fields: [
        {
          field: 'crop.code',
          rules: ['isKnownCrop'],
          messages: ['code must be a known crop'],
        },
      ],
    });
  }
  const data = {
    cropId: crop.id,
    sowingDate: new Date(sowingDate),
    season: seasonOf(sowingDate),
  };
  const { count } = await client.cropRotation.updateMany({
    where: { parcelId, endDate: null },
    data,
  });
  if (count === 0) {
    await client.cropRotation.create({ data: { parcelId, ...data } });
  }
}

/** The area always comes from the outline, never from the request. */
const toShape = (polygon: Polygon) => ({
  polygonGeoJson: polygon,
  areaHectares: hectaresOf(polygon),
});
