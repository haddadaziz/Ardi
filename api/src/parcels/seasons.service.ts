import { Injectable, NotFoundException } from '@nestjs/common';
import { isForeignKeyError } from '../database/errors.js';
import { invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ParcelWithSeasons } from './parcel.dto.js';
import { cropInUse, findParcel, lockParcel } from './parcels.service.js';
import {
  findRotationAlert,
  type NextCrop,
  suggestCrops,
  type Suggestion,
} from './rotation.js';
import type { NextSeasonDto, PastSeasonDto } from './season.dto.js';
import { refuseOverlap, toSeason } from './season-rules.js';

/** The crops of a parcel, season after season. */
@Injectable()
export class SeasonsService {
  constructor(private readonly prisma: PrismaService) {}

  /** What each crop would give if it came next. */
  async findNextCrops(
    farmId: string,
    parcelId: string,
  ): Promise<{ suggestions: Suggestion[]; crops: NextCrop[] }> {
    const [parcel, crops] = await Promise.all([
      findParcel(this.prisma, farmId, parcelId),
      this.prisma.crop.findMany({ orderBy: { name: 'asc' } }),
    ]);
    const { cropRotations, irrigationSystem } = parcel;
    const day = new Date();
    return {
      suggestions: suggestCrops(
        crops,
        cropRotations,
        irrigationSystem === 'RAINFED',
        day,
      ),
      crops: crops.map((crop) => ({
        crop,
        alert: findRotationAlert({ crop, sowingDate: day }, cropRotations),
      })),
    };
  }

  /** Closes the season in progress, then starts the next one or leaves the parcel bare. */
  startNext(
    farmId: string,
    parcelId: string,
    { endDate, crop }: NextSeasonDto,
  ): Promise<ParcelWithSeasons> {
    return this.change(farmId, parcelId, async (tx) => {
      const current = await tx.cropRotation.findFirst({
        where: { parcelId, endDate: null },
      });
      if (current) {
        if (!endDate || new Date(endDate) < current.sowingDate) {
          throw invalidField(
            'endDate',
            'isAfterSowing',
            'endDate must be given, and follow the sowing of the crop in place',
          );
        }
        await tx.cropRotation.update({
          where: { id: current.id },
          data: { endDate: new Date(endDate) },
        });
      } else if (!crop) {
        throw invalidField('crop', 'isDefined', 'There is no crop to end');
      }
      if (!crop) return;
      const season = await toSeason(tx, crop, 'crop.code');
      await refuseOverlap(tx, parcelId, season);
      await tx.cropRotation.create({ data: { parcelId, ...season } });
    });
  }

  addPast(
    farmId: string,
    parcelId: string,
    dto: PastSeasonDto,
  ): Promise<ParcelWithSeasons> {
    return this.change(farmId, parcelId, async (tx) => {
      const data = await toPastSeason(tx, dto);
      await refuseOverlap(tx, parcelId, data);
      await tx.cropRotation.create({ data: { parcelId, ...data } });
    });
  }

  updatePast(
    farmId: string,
    parcelId: string,
    id: string,
    dto: PastSeasonDto,
  ): Promise<ParcelWithSeasons> {
    return this.change(farmId, parcelId, async (tx) => {
      await findPast(tx, parcelId, id);
      const data = await toPastSeason(tx, dto);
      await refuseOverlap(tx, parcelId, data, id);
      await tx.cropRotation.update({ where: { id }, data });
    });
  }

  async removePast(
    farmId: string,
    parcelId: string,
    id: string,
  ): Promise<ParcelWithSeasons> {
    try {
      return await this.change(farmId, parcelId, async (tx) => {
        await findPast(tx, parcelId, id);
        await tx.cropRotation.delete({ where: { id } });
      });
    } catch (error) {
      if (isForeignKeyError(error)) throw cropInUse();
      throw error;
    }
  }

  private change(
    farmId: string,
    parcelId: string,
    write: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<ParcelWithSeasons> {
    return this.prisma.$transaction(async (tx) => {
      await lockParcel(tx, farmId, parcelId);
      await write(tx);
      return findParcel(tx, farmId, parcelId);
    });
  }
}

async function toPastSeason(
  client: Prisma.TransactionClient,
  dto: PastSeasonDto,
) {
  if (dto.endDate < dto.sowingDate) {
    throw invalidField(
      'endDate',
      'isAfterSowing',
      'endDate must follow sowingDate',
    );
  }
  const season = await toSeason(client, dto, 'code');
  return { ...season, endDate: new Date(dto.endDate) };
}

/** The season in progress is corrected with its parcel, not here. */
async function findPast(
  client: Prisma.TransactionClient,
  parcelId: string,
  id: string,
): Promise<void> {
  const season = await client.cropRotation.findFirst({
    where: { id, parcelId, endDate: { not: null } },
  });
  if (!season) {
    throw new NotFoundException({
      code: 'SEASON_NOT_FOUND',
      message: 'This past season does not exist',
    });
  }
}
