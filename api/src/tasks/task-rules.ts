import { Prisma } from '../generated/prisma/client.js';
import { InputCategory, TaskType } from '../generated/prisma/enums.js';

const DAY = 86_400_000;
const DOSE_DECIMALS = 3;
const MONEY_DECIMALS = 2;

const HERD_TYPES: TaskType[] = ['FEEDING', 'CLEANING'];

/** Feeding is for a herd and sowing for a parcel. Any other work suits both. */
export const suitsTarget = (type: TaskType, isOnHerd: boolean): boolean =>
  type === TaskType.OTHER || HERD_TYPES.includes(type) === isOnHerd;

export type WorkProblem = {
  field: 'waterVolumeM3' | 'darDays' | 'inputs';
  rule: string;
  message: string;
};

/**
 * What a type of task asks for. A phytosanitary product is only used in a treatment,
 * so that nobody skips its pre-harvest interval (DAR). A veterinary one waits for the
 * health record of the animals, which will ask for its own intervals.
 */
export function findWorkProblem(
  type: TaskType,
  work: {
    categories: InputCategory[];
    hasWater: boolean;
    darDays: number | null;
  },
): WorkProblem | null {
  const { categories, hasWater, darDays } = work;
  const isTreatment = type === TaskType.PHYTO_TREATMENT;
  if (hasWater && type !== TaskType.IRRIGATION) {
    return {
      field: 'waterVolumeM3',
      rule: 'suitsType',
      message: 'A volume of water is for an irrigation only',
    };
  }
  if (isTreatment !== (darDays !== null)) {
    return {
      field: 'darDays',
      rule: 'suitsType',
      message: 'darDays is needed for a treatment, and only for a treatment',
    };
  }
  if (categories.includes(InputCategory.PHYTO) !== isTreatment) {
    return {
      field: 'inputs',
      rule: isTreatment ? 'hasPhyto' : 'hasNoPhyto',
      message:
        'A treatment uses a phytosanitary product, and no other task does',
    };
  }
  if (categories.includes(InputCategory.VETERINARY)) {
    return {
      field: 'inputs',
      rule: 'hasNoVeterinary',
      message: 'A veterinary product cannot be used in a task',
    };
  }
  return null;
}

/** First day on which a harvest is allowed again. */
export const darEndOf = (treatedOn: Date, darDays: number): Date =>
  new Date(treatedOn.getTime() + darDays * DAY);

/** Null for a dose too small to be written. */
export function dosePerHectare(
  quantity: Prisma.Decimal,
  areaHectares: number,
): Prisma.Decimal | null {
  const dose = quantity.dividedBy(areaHectares).toDecimalPlaces(DOSE_DECIMALS);
  return dose.isZero() ? null : dose;
}

export const laborCostOf = (
  quantity: Prisma.Decimal | null,
  unitCost: Prisma.Decimal | null,
): Prisma.Decimal =>
  quantity && unitCost
    ? quantity.times(unitCost).toDecimalPlaces(MONEY_DECIMALS)
    : new Prisma.Decimal(0);
