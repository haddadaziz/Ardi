import { Injectable, NotFoundException } from '@nestjs/common';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Herd, Prisma } from '../generated/prisma/client.js';
import type {
  AddBreedingDto,
  BreedingWithBirths,
  FailBreedingDto,
  RecordBirthDto,
} from './breeding.dto.js';
import { gestationDaysOf } from './gestation.js';
import { EXIT_TYPES, presentOn } from './headcount.js';
import { findHerd, lockLivestock } from './livestock-rules.js';
import { requirePossible } from './movements.service.js';

const withBirths = {
  herd: { select: { species: true } },
  animal: {
    select: {
      tagNumber: true,
      name: true,
      herdId: true,
      movements: { select: { type: true } },
    },
  },
  births: {
    select: {
      quantity: true,
      animal: { select: { id: true, tagNumber: true, herdId: true } },
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.BreedingInclude;

/** From the mating to the birth. Each answer gives all the breedings of the herd. */
@Injectable()
export class BreedingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The births expected in the whole farm, the closest first. */
  findExpected(farmId: string): Promise<BreedingWithBirths[]> {
    return this.prisma.breeding.findMany({
      where: {
        herd: { farmId },
        closedOn: null,
        OR: [
          { animalId: null },
          {
            animal: { movements: { none: { type: { in: [...EXIT_TYPES] } } } },
          },
        ],
      },
      include: withBirths,
    });
  }

  async findAll(farmId: string, herdId: string): Promise<BreedingWithBirths[]> {
    await findHerd(this.prisma, farmId, herdId);
    return readBreedings(this.prisma, herdId);
  }

  /** A new breeding means that the one before did not take. */
  add(
    farmId: string,
    herdId: string,
    { animalId = null, females = null, date, ...dto }: AddBreedingDto,
  ): Promise<BreedingWithBirths[]> {
    return this.change(farmId, herdId, async (tx, herd) => {
      if (gestationDaysOf(herd.species) === null) {
        throw conflict('HERD_LAYS_EGGS', 'Poultry has no pregnancy to follow');
      }
      const isBatch = herd.tracking === 'BATCH';
      if (isBatch ? animalId || !females : !animalId || females) {
        throw invalidField(
          isBatch ? 'females' : 'animalId',
          'suitsTracking',
          'A batch gives a number of females, the other herds a mother',
        );
      }
      const day = new Date(date);
      if (animalId) {
        await requireMother(tx, herdId, animalId, day);
        const open = await tx.breeding.findFirst({
          where: { animalId, closedOn: null },
        });
        if (open && open.date > day) {
          throw invalidField(
            'date',
            'isAfterLastBreeding',
            'date must follow the last breeding of this animal',
          );
        }
        if (open) {
          await tx.breeding.update({
            where: { id: open.id },
            data: { outcome: 'FAILED', closedOn: day },
          });
        }
      } else {
        const movements = await tx.herdMovement.findMany({ where: { herdId } });
        const present = presentOn(movements, day);
        if (present === 0) {
          throw conflict(
            'NO_ANIMAL_ON_DAY',
            'This herd had no animal on that day',
          );
        }
        if (females! > present) {
          throw invalidField(
            'females',
            'areInHerd',
            'The herd had fewer animals on that day',
          );
        }
      }
      await tx.breeding.create({
        data: { ...dto, herdId, animalId, females: females ?? 1, date: day },
      });
    });
  }

  /** The young join the herd of their mother, with their arrival. */
  recordBirth(
    farmId: string,
    herdId: string,
    id: string,
    { date, young, quantity, isOver = false }: RecordBirthDto,
  ): Promise<BreedingWithBirths[]> {
    return this.change(farmId, herdId, async (tx, herd) => {
      const breeding = await findOpen(tx, herdId, id);
      const day = new Date(date);
      requireLater(breeding.date, day);
      const { animalId } = breeding;
      if (animalId ? !young || quantity !== undefined : young) {
        throw invalidField(
          animalId ? 'young' : 'quantity',
          'suitsTracking',
          'A batch gives a number of young, the other herds one line for each',
        );
      }
      if (animalId) {
        const mother = await requireMother(tx, herdId, animalId, day);
        for (const { tagNumber, name = null, sex } of young!) {
          const { id: childId } = await tx.animal.create({
            data: {
              farmId,
              herdId,
              tagNumber,
              name,
              sex,
              breed: mother.breed,
              birthDate: day,
              motherId: animalId,
            },
          });
          await tx.herdMovement.create({
            data: {
              herdId,
              animalId: childId,
              type: 'BIRTH',
              date: day,
              quantity: 1,
              breedingId: id,
            },
          });
        }
      } else {
        if (quantity === undefined || (quantity === 0 && !isOver)) {
          throw invalidField(
            'quantity',
            'isPositive',
            'quantity is needed, and 0 only ends the births',
          );
        }
        const movements = await tx.herdMovement.findMany({
          where: { herdId: herd.id },
        });
        if (presentOn(movements, day) === 0) {
          throw conflict(
            'NO_ANIMAL_ON_DAY',
            'This herd had no animal on that day',
          );
        }
        if (quantity > 0) {
          await tx.herdMovement.create({
            data: {
              herdId,
              type: 'BIRTH',
              date: day,
              quantity,
              breedingId: id,
            },
          });
        }
      }
      if (animalId || isOver) {
        await tx.breeding.update({
          where: { id },
          data: { outcome: 'BIRTH', closedOn: day },
        });
      }
    });
  }

  fail(
    farmId: string,
    herdId: string,
    id: string,
    { date }: FailBreedingDto,
  ): Promise<BreedingWithBirths[]> {
    return this.change(farmId, herdId, async (tx) => {
      const breeding = await findOpen(tx, herdId, id);
      if (breeding.births.length > 0) {
        throw conflict('BREEDING_HAS_BIRTHS', 'Young were born from it');
      }
      const day = new Date(date);
      requireLater(breeding.date, day);
      await tx.breeding.update({
        where: { id },
        data: { outcome: 'FAILED', closedOn: day },
      });
    });
  }

  /** For a mistake. The births written down with it are taken back, if nothing followed. */
  reopen(
    farmId: string,
    herdId: string,
    id: string,
  ): Promise<BreedingWithBirths[]> {
    return this.change(farmId, herdId, async (tx, herd) => {
      const { animalId } = await findBreeding(tx, herdId, id);
      const newer =
        animalId &&
        (await tx.breeding.findFirst({
          where: { animalId, closedOn: null, id: { not: id } },
        }));
      if (newer) {
        throw conflict(
          'BREEDING_REPLACED',
          'A later breeding of this animal is under way',
        );
      }
      await takeBackBirths(tx, id);
      await requirePossible(tx, herd.id);
      await tx.breeding.update({
        where: { id },
        data: { outcome: null, closedOn: null },
      });
    });
  }

  /** For a breeding written by mistake. */
  remove(
    farmId: string,
    herdId: string,
    id: string,
  ): Promise<BreedingWithBirths[]> {
    return this.change(farmId, herdId, async (tx) => {
      const { births } = await findBreeding(tx, herdId, id);
      if (births.length > 0) {
        throw conflict('BREEDING_HAS_BIRTHS', 'Young were born from it');
      }
      await tx.breeding.delete({ where: { id } });
    });
  }

  private async change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<BreedingWithBirths[]> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockLivestock(tx, farmId);
        await write(tx, await findHerd(tx, farmId, herdId));
        return readBreedings(tx, herdId);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw conflict('TAG_TAKEN', 'Another animal has this tag number');
      }
      throw error;
    }
  }
}

/** A breeding follows its mother to another herd. */
const breedingsOf = (herdId: string): Prisma.BreedingWhereInput => ({
  OR: [{ animal: { herdId } }, { animalId: null, herdId }],
});

const readBreedings = (
  client: Prisma.TransactionClient,
  herdId: string,
): Promise<BreedingWithBirths[]> =>
  client.breeding.findMany({
    where: breedingsOf(herdId),
    include: withBirths,
    orderBy: [{ date: 'desc' }, { id: 'asc' }],
  });

async function findBreeding(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
): Promise<BreedingWithBirths> {
  const breeding = await client.breeding.findFirst({
    where: { id, ...breedingsOf(herdId) },
    include: withBirths,
  });
  if (!breeding) {
    throw new NotFoundException({
      code: 'BREEDING_NOT_FOUND',
      message: 'This breeding does not exist',
    });
  }
  return breeding;
}

async function findOpen(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
): Promise<BreedingWithBirths> {
  const breeding = await findBreeding(client, herdId, id);
  if (breeding.closedOn) {
    throw conflict('BREEDING_CLOSED', 'This breeding is already over');
  }
  return breeding;
}

function requireLater(bredOn: Date, day: Date): void {
  if (day <= bredOn) {
    throw invalidField(
      'date',
      'isAfterBreeding',
      'date must follow the breeding',
    );
  }
}

/** A female of the herd, on the farm on that day. */
async function requireMother(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
  day: Date,
) {
  const mother = await client.animal.findFirst({
    where: { id, herdId, sex: 'FEMALE' },
    include: { movements: true },
  });
  if (!mother || presentOn(mother.movements, day) === 0) {
    throw invalidField(
      'animalId',
      'isMother',
      'The mother must be a female of this herd, there on that day',
    );
  }
  return mother;
}

/** The young go away with their birth, unless something was written about them since. */
async function takeBackBirths(
  client: Prisma.TransactionClient,
  breedingId: string,
): Promise<void> {
  const animals = await client.animal.findMany({
    where: { movements: { some: { breedingId } } },
    include: {
      _count: {
        select: {
          movements: true,
          children: true,
          cares: true,
          diseases: true,
          breedings: true,
          outputs: true,
          weighings: true,
        },
      },
    },
  });
  const isUsed = animals.some(
    ({ _count: { movements, ...others } }) =>
      movements > 1 || Object.values(others).some((count) => count > 0),
  );
  if (isUsed) {
    throw conflict(
      'YOUNG_HAVE_RECORDS',
      'Something was written about the young since their birth',
    );
  }
  await client.animal.deleteMany({
    where: { id: { in: animals.map(({ id }) => id) } },
  });
  await client.herdMovement.deleteMany({ where: { breedingId } });
}
