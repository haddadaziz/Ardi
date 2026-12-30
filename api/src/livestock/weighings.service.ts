import { Injectable, NotFoundException } from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Herd, Prisma } from '../generated/prisma/client.js';
import {
  dailyGain,
  type FeedConversion,
  feedConversion,
  type FeedGiven,
} from './growth.js';
import { presentOn } from './headcount.js';
import { findHerd, lockLivestock } from './livestock-rules.js';
import type { HerdGrowth, RecordWeighingDto } from './weighing.dto.js';

/** The weights of the animals. Each answer gives all those of the herd. */
@Injectable()
export class WeighingsService {
  constructor(private readonly prisma: PrismaService) {}

  async find(farmId: string, herdId: string): Promise<HerdGrowth> {
    return readGrowth(this.prisma, await findHerd(this.prisma, farmId, herdId));
  }

  /** A second weighing on the same day corrects the first one. */
  record(
    farmId: string,
    herdId: string,
    { date, animals, weightKg, animalCount }: RecordWeighingDto,
  ): Promise<HerdGrowth> {
    return this.change(farmId, herdId, async (tx, herd) => {
      const day = new Date(date);
      if (herd.tracking === 'BATCH') {
        if (animals || !weightKg || !animalCount) {
          throw invalidField(
            animals ? 'animals' : weightKg ? 'animalCount' : 'weightKg',
            'suitsTracking',
            'A batch gives an average weight, and how many were weighed',
          );
        }
        const movements = await tx.herdMovement.findMany({ where: { herdId } });
        const present = presentOn(movements, day);
        if (present === 0) {
          throw conflict(
            'NO_ANIMAL_ON_DAY',
            'This herd had no animal on that day',
          );
        }
        if (animalCount > present) {
          throw invalidField(
            'animalCount',
            'areInHerd',
            'The herd had fewer animals on that day',
          );
        }
        await tx.weighing.deleteMany({
          where: { herdId, animalId: null, date: day },
        });
        await tx.weighing.create({
          data: { herdId, date: day, weightKg, animalCount },
        });
        return;
      }
      if (!animals || weightKg || animalCount) {
        throw invalidField(
          'animals',
          'suitsTracking',
          'Each animal of this herd has its own weight',
        );
      }
      const ids = animals.map(({ animalId }) => animalId);
      const found = await tx.animal.findMany({
        where: { id: { in: ids }, herdId },
        include: { movements: true },
      });
      if (
        found.length !== ids.length ||
        found.some(({ movements }) => presentOn(movements, day) === 0)
      ) {
        throw invalidField(
          'animals',
          'areInHerd',
          'The animals must be in this herd, on the farm on that day',
        );
      }
      await tx.weighing.deleteMany({
        where: { animalId: { in: ids }, date: day },
      });
      await tx.weighing.createMany({
        data: animals.map(({ animalId, weightKg }) => ({
          animalId,
          weightKg,
          herdId,
          date: day,
        })),
      });
    });
  }

  remove(farmId: string, herdId: string, id: string): Promise<HerdGrowth> {
    return this.change(farmId, herdId, async (tx) => {
      const { count } = await tx.weighing.deleteMany({
        where: { id, ...weighingsOf(herdId) },
      });
      if (count === 0) {
        throw new NotFoundException({
          code: 'WEIGHING_NOT_FOUND',
          message: 'This weighing does not exist',
        });
      }
    });
  }

  private change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<HerdGrowth> {
    return this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      const herd = await findHerd(tx, farmId, herdId);
      await write(tx, herd);
      return readGrowth(tx, herd);
    });
  }
}

/** A weight follows its animal to another herd. */
const weighingsOf = (herdId: string): Prisma.WeighingWhereInput => ({
  OR: [{ animal: { herdId } }, { animalId: null, herdId }],
});

async function readGrowth(
  client: Prisma.TransactionClient,
  herd: Herd,
): Promise<HerdGrowth> {
  const rows = await client.weighing.findMany({
    where: weighingsOf(herd.id),
    include: { animal: { select: { tagNumber: true } } },
    orderBy: [{ date: 'desc' }, { animal: { tagNumber: 'asc' } }],
  });
  const weightOf = ({ date, weightKg }: (typeof rows)[number]) => ({
    date,
    weightKg: weightKg.toNumber(),
  });
  // Sorted from the latest: the next one of the same animal is the one before.
  const latest = new Map<string | null, (typeof rows)[number]>();
  const gains = new Map<string, number | null>();
  for (const row of rows) {
    const later = latest.get(row.animalId);
    if (later) gains.set(later.id, dailyGain(weightOf(later), weightOf(row)));
    latest.set(row.animalId, row);
  }
  return {
    weighings: rows.map(({ animal, ...row }) => ({
      ...row,
      animalTag: animal?.tagNumber ?? null,
      dailyGain: gains.get(row.id) ?? null,
    })),
    conversion:
      herd.species === 'POULTRY'
        ? await readConversion(client, herd.id, rows.map(weightOf))
        : null,
  };
}

async function readConversion(
  client: Prisma.TransactionClient,
  herdId: string,
  weights: { date: Date; weightKg: number }[],
): Promise<FeedConversion | null> {
  const last = weights.at(0);
  if (!last || weights.length < 2) return null;
  const tasks = await client.task.findMany({
    where: { herdId, type: 'FEEDING', status: 'COMPLETED' },
    include: { inputs: { include: { inputItem: true } } },
  });
  const given = tasks.map((task): FeedGiven => {
    const feed = task.inputs.filter(
      ({ inputItem }) => inputItem.category === 'FEED',
    );
    return {
      date: task.completedAt!,
      durationDays: task.durationDays,
      quantityKg: feed.some(({ inputItem }) => inputItem.unit !== 'KG')
        ? null
        : feed.reduce((sum, { quantity }) => sum + quantity.toNumber(), 0),
    };
  });
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  return feedConversion(weights, given, presentOn(movements, last.date));
}
