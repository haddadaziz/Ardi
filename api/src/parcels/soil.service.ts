import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Crop,
  Parcel,
  Prisma,
  SoilAnalysis,
} from '../generated/prisma/client.js';
import { findParcel, lockParcel } from './parcels.service.js';
import type { SaveSoilAnalysisDto } from './soil.dto.js';

export type ParcelSoil = {
  parcel: Parcel;
  /** The crop to compare with, or none for a bare parcel. */
  crop: Crop | null;
  /** The latest first. */
  analyses: SoilAnalysis[];
};

/** The laboratory results of a parcel. */
@Injectable()
export class SoilService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    farmId: string,
    parcelId: string,
    cropCode?: string,
  ): Promise<ParcelSoil> {
    return readSoil(this.prisma, farmId, parcelId, cropCode);
  }

  add(
    farmId: string,
    parcelId: string,
    dto: SaveSoilAnalysisDto,
  ): Promise<ParcelSoil> {
    return this.change(farmId, parcelId, async (tx) => {
      await refuseSameDay(tx, parcelId, dto);
      await tx.soilAnalysis.create({ data: { parcelId, ...toRow(dto) } });
    });
  }

  update(
    farmId: string,
    parcelId: string,
    id: string,
    dto: SaveSoilAnalysisDto,
  ): Promise<ParcelSoil> {
    return this.change(farmId, parcelId, async (tx) => {
      await requireAnalysis(tx, parcelId, id);
      await refuseSameDay(tx, parcelId, dto, id);
      await tx.soilAnalysis.update({ where: { id }, data: toRow(dto) });
    });
  }

  remove(farmId: string, parcelId: string, id: string): Promise<ParcelSoil> {
    return this.change(farmId, parcelId, async (tx) => {
      await requireAnalysis(tx, parcelId, id);
      await tx.soilAnalysis.delete({ where: { id } });
    });
  }

  private change(
    farmId: string,
    parcelId: string,
    write: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<ParcelSoil> {
    return this.prisma.$transaction(async (tx) => {
      await lockParcel(tx, farmId, parcelId);
      await write(tx);
      return readSoil(tx, farmId, parcelId);
    });
  }
}

async function readSoil(
  client: Prisma.TransactionClient,
  farmId: string,
  parcelId: string,
  cropCode?: string,
): Promise<ParcelSoil> {
  const parcel = await findParcel(client, farmId, parcelId);
  const current = parcel.cropRotations.find(({ endDate }) => !endDate);
  const crop = cropCode
    ? await client.crop.findUnique({ where: { code: cropCode } })
    : (current?.crop ?? null);
  if (cropCode && !crop) {
    throw invalidField('crop', 'isKnownCrop', 'crop must be a known crop');
  }
  const analyses = await client.soilAnalysis.findMany({
    where: { parcelId },
    orderBy: { analysisDate: 'desc' },
  });
  return { parcel, crop, analyses };
}

const toRow = ({ analysisDate, ...values }: SaveSoilAnalysisDto) => ({
  ...values,
  analysisDate: new Date(analysisDate),
});

async function requireAnalysis(
  client: Prisma.TransactionClient,
  parcelId: string,
  id: string,
): Promise<void> {
  const analysis = await client.soilAnalysis.findFirst({
    where: { id, parcelId },
  });
  if (!analysis) {
    throw new NotFoundException({
      code: 'SOIL_ANALYSIS_NOT_FOUND',
      message: 'This soil analysis does not exist',
    });
  }
}

/** The parcel must be locked before, so that two requests cannot both pass. */
async function refuseSameDay(
  client: Prisma.TransactionClient,
  parcelId: string,
  { analysisDate }: SaveSoilAnalysisDto,
  exceptId?: string,
): Promise<void> {
  const other = await client.soilAnalysis.findFirst({
    where: {
      parcelId,
      analysisDate: new Date(analysisDate),
      id: { not: exceptId },
    },
  });
  if (other) {
    throw new ConflictException({
      code: 'SOIL_ANALYSIS_EXISTS',
      message: 'This parcel already has an analysis on this day',
    });
  }
}
