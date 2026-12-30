import { ConflictException } from '@nestjs/common';
import { invalidField } from '../common/errors/refusals.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ActiveCropDto } from './parcel.dto.js';
import { seasonOf } from './season.js';

/** The day a crop ends can also be the day of the next sowing: both are in place. */
export const isInPlace = (
  { sowingDate, endDate }: { sowingDate: Date; endDate: Date | null },
  day: Date,
): boolean => sowingDate <= day && (!endDate || endDate >= day);

/** What the database keeps of a sowing. */
export async function toSeason(
  client: Prisma.TransactionClient,
  { code, sowingDate }: ActiveCropDto,
  field: string,
) {
  const crop = await client.crop.findUnique({ where: { code } });
  if (!crop) {
    throw invalidField(field, 'isKnownCrop', 'code must be a known crop');
  }
  return {
    cropId: crop.id,
    sowingDate: new Date(sowingDate),
    season: seasonOf(sowingDate),
  };
}

/**
 * A parcel has one crop at a time. One can be sown the day the other ends. The parcel
 * must be locked before, so that two requests cannot both pass.
 */
export async function refuseOverlap(
  client: Prisma.TransactionClient,
  parcelId: string,
  { sowingDate, endDate }: { sowingDate: Date; endDate?: Date },
  exceptId?: string,
): Promise<void> {
  const other = await client.cropRotation.findFirst({
    where: {
      parcelId,
      id: { not: exceptId },
      ...(endDate && { sowingDate: { lt: endDate } }),
      OR: [{ endDate: null }, { endDate: { gt: sowingDate } }],
    },
  });
  if (other) {
    throw new ConflictException({
      code: 'SEASON_OVERLAP',
      message: 'Another crop was on this parcel at these dates',
    });
  }
}
