import { Injectable, NotFoundException } from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Herd, Prisma } from '../generated/prisma/client.js';
import { presentOn } from '../livestock/headcount.js';
import { findHerd, lockLivestock } from '../livestock/livestock-rules.js';
import type { HerdHealthDetail, SaveDiseaseDto } from './animal-health.dto.js';
import { readHealthDetail } from './animal-health.service.js';

/** The diseases seen on the animals. Each answer gives the whole health of the herd. */
@Injectable()
export class DiseasesService {
  constructor(private readonly prisma: PrismaService) {}

  add(
    reportedById: string,
    farmId: string,
    herdId: string,
    { animalId = null, ...dto }: SaveDiseaseDto,
  ): Promise<HerdHealthDetail> {
    return this.change(farmId, herdId, async (tx, herd) => {
      await requirePresence(tx, herd, animalId, new Date(dto.observedOn));
      await tx.animalDisease.create({
        data: { ...toRow(dto), herdId, animalId, reportedById },
      });
    });
  }

  /** The animal does not change: a mistake is removed, then written again. */
  update(
    farmId: string,
    herdId: string,
    id: string,
    dto: SaveDiseaseDto,
  ): Promise<HerdHealthDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findDisease(tx, herdId, id);
      await tx.animalDisease.update({ where: { id }, data: toRow(dto) });
    });
  }

  remove(
    farmId: string,
    herdId: string,
    id: string,
  ): Promise<HerdHealthDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findDisease(tx, herdId, id);
      await tx.animalDisease.delete({ where: { id } });
    });
  }

  private change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<HerdHealthDetail> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      await write(tx, await findHerd(tx, farmId, herdId));
      return readHealthDetail(tx, farmId, herdId);
    });
  }
}

async function requirePresence(
  client: Prisma.TransactionClient,
  { id: herdId, tracking }: Herd,
  animalId: string | null,
  day: Date,
): Promise<void> {
  if (animalId && tracking === 'BATCH') {
    throw invalidField(
      'animalId',
      'suitsTracking',
      'The animals of a batch are not followed one by one',
    );
  }
  const movements = await client.herdMovement.findMany({
    where: { herdId, ...(animalId && { animalId }) },
  });
  if (presentOn(movements, day) > 0) return;
  if (!animalId) {
    throw conflict('NO_ANIMAL_ON_DAY', 'This herd had no animal on that day');
  }
  throw invalidField(
    'animalId',
    'isInHerd',
    'The animal must be in this herd on that day',
  );
}

function toRow(dto: Omit<SaveDiseaseDto, 'animalId'>) {
  const { name, severity, observedOn, resolvedOn, notes } = dto;
  if (resolvedOn && resolvedOn < observedOn) {
    throw invalidField(
      'resolvedOn',
      'isAfterObservation',
      'resolvedOn must follow observedOn',
    );
  }
  return {
    name,
    severity,
    observedOn: new Date(observedOn),
    resolvedOn: resolvedOn ? new Date(resolvedOn) : null,
    notes: notes ?? null,
  };
}

async function findDisease(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
): Promise<void> {
  const disease = await client.animalDisease.findFirst({
    where: {
      id,
      OR: [{ animal: { herdId } }, { animalId: null, herdId }],
    },
  });
  if (!disease) {
    throw new NotFoundException({
      code: 'DISEASE_NOT_FOUND',
      message: 'This disease does not exist',
    });
  }
}
