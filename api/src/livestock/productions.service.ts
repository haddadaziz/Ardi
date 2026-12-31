import { Injectable, NotFoundException } from '@nestjs/common';
import {
  caresOfBatch,
  isWithheld,
  readBatchTransfers,
  readCares,
} from '../animal-health/withdrawal.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Herd,
  HerdMovement,
  Prisma,
  ProductionType,
  Species,
} from '../generated/prisma/client.js';
import { today } from '../parcels/season.js';
import { presentOn } from './headcount.js';
import { findHerd, lockLivestock } from './livestock-rules.js';
import type {
  HerdProduction,
  ProductionDay,
  SaveProductionDto,
} from './production.dto.js';
import { previousWeekEnd, weekAverage } from './yield.js';

const MAX_DAYS = 90;

/** The milk and the eggs, day by day. Each answer gives the production of the herd. */
@Injectable()
export class ProductionsService {
  constructor(private readonly prisma: PrismaService) {}

  async find(farmId: string, herdId: string): Promise<HerdProduction> {
    const herd = await findHerd(this.prisma, farmId, herdId);
    return readProduction(this.prisma, herd);
  }

  /**
   * Replaces what was written for that day: sending the same form twice changes nothing.
   * The milk given during a withdrawal period is written down too, since it was milked.
   */
  save(
    farmId: string,
    herdId: string,
    date: string,
    dto: SaveProductionDto,
  ): Promise<HerdProduction> {
    return this.change(farmId, herdId, async (tx, herd) => {
      const type = productOf(herd.species);
      requireFields(herd, type, dto);
      const day = new Date(date);
      const movements = await tx.herdMovement.findMany({ where: { herdId } });
      const present = presentOn(movements, day);
      if (present === 0) {
        throw conflict(
          'NO_ANIMAL_ON_DAY',
          'This herd had no animal on that day',
        );
      }
      const { quantity, animalCount, brokenEggs, animals } = dto;
      if (animalCount && animalCount > present) {
        throw invalidField(
          'animalCount',
          'areInHerd',
          'The herd had fewer animals on that day',
        );
      }
      if (animals) await requireFemales(tx, movements, animals, day);
      await tx.production.deleteMany({ where: { herdId, date: day } });
      await tx.production.createMany({
        data: animals
          ? animals.map(({ animalId, quantity }) => ({
              animalId,
              quantity,
              herdId,
              type,
              date: day,
            }))
          : [
              {
                herdId,
                type,
                date: day,
                quantity: quantity!,
                animalCount,
                brokenEggs: type === 'EGG' ? (brokenEggs ?? 0) : null,
              },
            ],
      });
    });
  }

  remove(
    farmId: string,
    herdId: string,
    date: string,
  ): Promise<HerdProduction> {
    return this.change(farmId, herdId, async (tx) => {
      const { count } = await tx.production.deleteMany({
        where: { herdId, date: new Date(date) },
      });
      if (count === 0) {
        throw new NotFoundException({
          code: 'PRODUCTION_NOT_FOUND',
          message: 'Nothing was written for that day',
        });
      }
    });
  }

  private async change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<HerdProduction> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockLivestock(tx, farmId);
        const herd = await findHerd(tx, farmId, herdId);
        await write(tx, herd);
        return readProduction(tx, herd);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw conflict(
          'MILK_IN_OTHER_HERD',
          'The milk of an animal is already written in another herd that day',
        );
      }
      throw error;
    }
  }
}

const productOf = (species: Species): ProductionType =>
  species === 'POULTRY' ? 'EGG' : 'MILK';

function requireFields(
  { tracking }: Herd,
  type: ProductionType,
  { quantity, animalCount, brokenEggs, animals }: SaveProductionDto,
): void {
  const refuse = (field: string, rule: string, message: string) => {
    throw invalidField(field, rule, message);
  };
  if (animals && (type === 'EGG' || tracking === 'BATCH')) {
    refuse('animals', 'suitsTracking', 'These animals are not measured alone');
  }
  if ((quantity === undefined) !== (animals !== undefined)) {
    refuse('quantity', 'isDefined', 'Give a quantity, or one for each animal');
  }
  const needsCount = type === 'MILK' && !animals;
  if (needsCount !== (animalCount !== undefined)) {
    refuse('animalCount', 'suitsType', 'For the milk of a whole herd only');
  }
  if (type === 'MILK' && brokenEggs !== undefined) {
    refuse('brokenEggs', 'suitsType', 'Only poultry lays eggs');
  }
  if (type === 'EGG' && !Number.isInteger(quantity)) {
    refuse('quantity', 'isInt', 'Eggs are counted one by one');
  }
  if (brokenEggs !== undefined && brokenEggs > quantity!) {
    refuse('brokenEggs', 'isPart', 'More eggs are broken than collected');
  }
}

/** Females, in this herd on that day, even if they left it since. */
async function requireFemales(
  client: Prisma.TransactionClient,
  movements: HerdMovement[],
  animals: { animalId: string }[],
  day: Date,
): Promise<void> {
  const ids = animals.map(({ animalId }) => animalId);
  const females = await client.animal.count({
    where: { id: { in: ids }, sex: 'FEMALE' },
  });
  const areThere = ids.every(
    (id) =>
      presentOn(
        movements.filter(({ animalId }) => animalId === id),
        day,
      ) > 0,
  );
  if (females !== ids.length || !areThere) {
    throw invalidField(
      'animals',
      'areInHerd',
      'The animals must be females of this herd, there on that day',
    );
  }
}

async function readProduction(
  client: Prisma.TransactionClient,
  { id: herdId, farmId, species, tracking }: Herd,
): Promise<HerdProduction> {
  const type = productOf(species);
  const dates = await client.production.findMany({
    where: { herdId },
    distinct: ['date'],
    select: { date: true },
    orderBy: { date: 'desc' },
    take: MAX_DAYS,
  });
  const first = dates.at(-1)?.date;
  const rows = first
    ? await client.production.findMany({
        where: { herdId, date: { gte: first } },
        include: { animal: { select: { tagNumber: true } } },
      })
    : [];
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  const cares = first ? await readCares(client, farmId, { after: first }) : [];
  const transfers = await readBatchTransfers(client, farmId);
  const caresOn = (day: Date, animalId?: string) =>
    (tracking === 'BATCH'
      ? caresOfBatch(herdId, day, cares, transfers)
      : cares.filter(({ animalIds }) =>
          animalId
            ? animalIds.includes(animalId)
            : animalIds.some((id) => isThere(id, day)),
        )
    ).some((care) => isWithheld(care, type, day));
  const isThere = (id: string, day: Date) =>
    presentOn(
      movements.filter(({ animalId }) => animalId === id),
      day,
    ) > 0;

  const days = dates.map(({ date }): ProductionDay => {
    const own = rows.filter((row) => +row.date === +date);
    const animals = own
      .flatMap(({ animalId, animal, quantity }) =>
        animalId
          ? {
              animalId,
              tagNumber: animal!.tagNumber,
              quantity: quantity.toNumber(),
              isWithheld: caresOn(date, animalId),
            }
          : [],
      )
      .toSorted((a, b) => a.tagNumber.localeCompare(b.tagNumber));
    const whole = own.find(({ animalId }) => !animalId);
    if (!whole) {
      return {
        date,
        quantity: sumOf(animals),
        // One that gave nothing, dry or sick, was not milked.
        animalCount: animals.filter(({ quantity }) => quantity > 0).length,
        brokenEggs: null,
        withheld: sumOf(animals.filter(({ isWithheld }) => isWithheld)),
        animals,
      };
    }
    const quantity = whole.quantity.toNumber();
    return {
      date,
      quantity,
      animalCount: whole.animalCount ?? presentOn(movements, date),
      brokenEggs: whole.brokenEggs,
      // One treated animal spoils the milk of the whole tank.
      withheld: caresOn(date) ? quantity : 0,
      animals: [],
    };
  });
  const end = new Date(today());
  return {
    type,
    days,
    week: weekAverage(days, end),
    weekBefore: weekAverage(days, previousWeekEnd(end)),
  };
}

/** Liters have two decimals: adding them must not show others. */
const sumOf = (rows: { quantity: number }[]): number =>
  Number(rows.reduce((sum, { quantity }) => sum + quantity, 0).toFixed(2));
