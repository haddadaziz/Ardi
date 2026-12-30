import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma, Species } from '../generated/prisma/client.js';
import { headcountOf } from '../livestock/headcount.js';
import { findHerd } from '../livestock/livestock-rules.js';
import { isForMeat } from '../livestock/movements.service.js';
import { today } from '../parcels/season.js';
import type {
  BrokenExit,
  HerdHealth,
  HerdHealthDetail,
  HerdWithdrawal,
} from './animal-health.dto.js';
import { CARE_TYPES } from './care-rules.js';
import { findMortality } from './mortality.js';
import {
  type AnimalProduct,
  type Care,
  caresOfBatch,
  endOf,
  isWithheld,
  readBatchTransfers,
  readCares,
} from './withdrawal.js';

const withAuthor = {
  animal: { select: { tagNumber: true } },
  reportedBy: { select: { fullName: true } },
} satisfies Prisma.AnimalDiseaseInclude;

/** Works out the health of the herds on each read: none of it is stored. */
@Injectable()
export class AnimalHealthService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(farmId: string): Promise<HerdHealth[]> {
    return readHealth(this.prisma, farmId);
  }

  find(farmId: string, herdId: string): Promise<HerdHealthDetail> {
    return readHealthDetail(this.prisma, farmId, herdId);
  }
}

export async function readHealthDetail(
  client: Prisma.TransactionClient,
  farmId: string,
  herdId: string,
): Promise<HerdHealthDetail> {
  await findHerd(client, farmId, herdId);
  const [health] = await readHealth(client, farmId, herdId);
  return {
    ...health,
    diseases: await client.animalDisease.findMany({
      where: diseasesOf(herdId),
      include: withAuthor,
      orderBy: [
        { resolvedOn: { sort: 'desc', nulls: 'first' } },
        { observedOn: 'desc' },
        { id: 'asc' },
      ],
    }),
    brokenExits: await findBrokenExits(client, farmId, herdId),
  };
}

/** A disease follows its animal to another herd. */
const diseasesOf = (herdId: string): Prisma.AnimalDiseaseWhereInput => ({
  OR: [{ animal: { herdId } }, { animalId: null, herdId }],
});

async function readHealth(
  client: Prisma.TransactionClient,
  farmId: string,
  id?: string,
): Promise<HerdHealth[]> {
  const day = new Date(today());
  const herds = await client.herd.findMany({
    where: { farmId, id },
    include: {
      movements: { select: { type: true, date: true, quantity: true } },
      animals: {
        select: {
          id: true,
          tagNumber: true,
          movements: { select: { type: true, quantity: true } },
        },
        orderBy: { tagNumber: 'asc' },
      },
      tasks: {
        where: {
          type: { in: CARE_TYPES },
          status: { in: ['TODO', 'IN_PROGRESS'] },
        },
        select: { id: true, title: true, scheduledDate: true },
        orderBy: { scheduledDate: 'asc' },
        take: 1,
      },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const cares = await readCares(client, farmId, { after: day });
  const transfers = await readBatchTransfers(client, farmId);
  const lasting = await client.animalDisease.findMany({
    where: { herd: { farmId }, resolvedOn: null },
    include: { animal: { select: { herdId: true } } },
  });
  return herds.map((herd) => {
    const headcount = headcountOf(herd.movements);
    const present = herd.animals.filter(
      ({ movements }) => headcountOf(movements) > 0,
    );
    const products = productsOf(herd.species);
    const isBatch = herd.tracking === 'BATCH';
    const withdrawals =
      headcount === 0
        ? []
        : isBatch
          ? withdrawalsOfBatch(
              caresOfBatch(herd.id, day, cares, transfers),
              products,
              day,
            )
          : withdrawalsOfAnimals(cares, present, products, day);
    return {
      herdId: herd.id,
      withdrawals,
      mortality: findMortality(headcount, herd.movements, day),
      sick: lasting.filter(
        (disease) => (disease.animal?.herdId ?? disease.herdId) === herd.id,
      ),
      nextCare: herd.tasks.at(0) ?? null,
    };
  });
}

const productsOf = (species: Species): AnimalProduct[] =>
  species === 'POULTRY' ? ['MEAT', 'EGG'] : ['MEAT', 'MILK'];

const latest = (cares: Care[], product: AnimalProduct): Care =>
  cares.reduce((last, care) =>
    endOf(care, product)! > endOf(last, product)! ? care : last,
  );

function withdrawalsOfBatch(
  cares: Care[],
  products: AnimalProduct[],
  day: Date,
): HerdWithdrawal[] {
  return products.flatMap((product) => {
    const active = cares.filter((care) => isWithheld(care, product, day));
    if (active.length === 0) return [];
    const care = latest(active, product);
    return { product, care, endDate: endOf(care, product)!, animals: [] };
  });
}

function withdrawalsOfAnimals(
  cares: Care[],
  animals: { id: string; tagNumber: string }[],
  products: AnimalProduct[],
  day: Date,
): HerdWithdrawal[] {
  return products.flatMap((product) => {
    const active = cares.filter((care) => isWithheld(care, product, day));
    const withheld = animals.flatMap(({ id, tagNumber }) => {
      const own = active.filter(({ animalIds }) => animalIds.includes(id));
      if (own.length === 0) return [];
      const care = latest(own, product);
      return { id, tagNumber, care, endDate: endOf(care, product)! };
    });
    if (withheld.length === 0) return [];
    const care = latest(
      withheld.map(({ care }) => care),
      product,
    );
    return {
      product,
      care,
      endDate: endOf(care, product)!,
      animals: withheld.map(({ id, tagNumber, endDate }) => ({
        id,
        tagNumber,
        endDate,
      })),
    };
  });
}

/** Sold or slaughtered before a care was written down, whose period was not over. */
async function findBrokenExits(
  client: Prisma.TransactionClient,
  farmId: string,
  herdId: string,
): Promise<BrokenExit[]> {
  const movements = await client.herdMovement.findMany({
    where: { herdId },
    include: { animal: { select: { tagNumber: true } } },
    orderBy: { date: 'desc' },
  });
  const exits = movements.filter(({ type }) => isForMeat(type));
  if (exits.length === 0) return [];
  const cares = await readCares(client, farmId);
  const transfers = await readBatchTransfers(client, farmId);
  return exits.flatMap(({ id, type, date, quantity, animalId, animal }) => {
    const broken = (
      animalId
        ? cares.filter(({ animalIds }) => animalIds.includes(animalId))
        : caresOfBatch(herdId, date, cares, transfers)
    ).filter((care) => isWithheld(care, 'MEAT', date));
    if (broken.length === 0) return [];
    const care = latest(broken, 'MEAT');
    return {
      id,
      type,
      date,
      quantity,
      animalTag: animal?.tagNumber ?? null,
      care,
      endDate: care.meatEndDate!,
    };
  });
}
