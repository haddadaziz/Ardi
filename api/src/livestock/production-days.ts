import {
  caresOfBatch,
  isWithheld,
  readBatchTransfers,
  readCares,
} from '../animal-health/withdrawal.js';
import type {
  Herd,
  Prisma,
  ProductionType,
  Species,
} from '../generated/prisma/client.js';
import { presentOn } from './headcount.js';
import type { ProductionDay } from './production.dto.js';

export const productOf = (species: Species): ProductionType =>
  species === 'POULTRY' ? 'EGG' : 'MILK';

/** The days written down between two dates, the latest first. */
export async function readProductionDays(
  client: Prisma.TransactionClient,
  { id: herdId, farmId, species, tracking }: Herd,
  { from, to }: { from: Date; to?: Date },
): Promise<ProductionDay[]> {
  const type = productOf(species);
  const rows = await client.production.findMany({
    where: { herdId, date: { gte: from, lte: to } },
    include: { animal: { select: { tagNumber: true } } },
    orderBy: { date: 'desc' },
  });
  const dates = [...new Set(rows.map(({ date }) => date.getTime()))];
  const movements = await client.herdMovement.findMany({ where: { herdId } });
  const cares = await readCares(client, farmId, { after: from });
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

  return dates.map((time): ProductionDay => {
    const date = new Date(time);
    const own = rows.filter((row) => +row.date === time);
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
}

/** Liters have two decimals: adding them must not show others. */
const sumOf = (rows: { quantity: number }[]): number =>
  Number(rows.reduce((sum, { quantity }) => sum + quantity, 0).toFixed(2));
