import { InputCategory, Species, TaskType } from '../generated/prisma/enums.js';

/** What the health record of a herd is made of. They are planned like any other task. */
export const CARE_TYPES: TaskType[] = [
  TaskType.VACCINATION,
  TaskType.VET_TREATMENT,
  TaskType.VET_VISIT,
];

export const isCare = (type: TaskType): boolean => CARE_TYPES.includes(type);

/** An injection or a medicine: something stays in the animal. A visit alone does not. */
export const hasWithdrawal = (type: TaskType): boolean =>
  type === TaskType.VACCINATION || type === TaskType.VET_TREATMENT;

export type Withdrawal = {
  meatDays: number;
  milkDays?: number | null;
  eggDays?: number | null;
};

export type CareProblem = {
  field:
    | 'inputs'
    | 'durationDays'
    | 'dosage'
    | 'withdrawal'
    | 'milkDays'
    | 'eggDays'
    | 'animalIds'
    | 'nextOn';
  rule: string;
  message: string;
};

/**
 * What a care asks for. A treatment names its product, its dose and its duration. The
 * product of a vaccination can be missing: the vaccine of a national campaign does not
 * come from the stock of the farm.
 */
export function findCareProblem(
  type: TaskType,
  species: Species | null,
  work: {
    categories: InputCategory[];
    durationDays: number | null;
    dosage: string | null;
    withdrawal: Withdrawal | null;
  },
): CareProblem | null {
  const { categories, durationDays, dosage, withdrawal } = work;
  const isTreatment = type === TaskType.VET_TREATMENT;
  const hasProduct = categories.includes(InputCategory.VETERINARY);
  if (hasProduct && !hasWithdrawal(type)) {
    return {
      field: 'inputs',
      rule: 'hasNoVeterinary',
      message:
        'A veterinary product is for a vaccination or a veterinary treatment',
    };
  }
  if (isTreatment && !hasProduct) {
    return {
      field: 'inputs',
      rule: 'hasVeterinary',
      message: 'A veterinary treatment uses a veterinary product',
    };
  }
  if (
    isTreatment
      ? durationDays === null
      : durationDays !== null && type !== TaskType.FEEDING
  ) {
    return {
      field: 'durationDays',
      rule: 'suitsType',
      message: 'durationDays is needed for a treatment, and can suit a feeding',
    };
  }
  if (isTreatment ? !dosage : dosage && !hasWithdrawal(type)) {
    return {
      field: 'dosage',
      rule: 'suitsType',
      message: 'dosage is needed for a treatment, and useless without product',
    };
  }
  if (hasWithdrawal(type) !== (withdrawal !== null)) {
    return {
      field: 'withdrawal',
      rule: 'suitsType',
      message:
        'withdrawal is needed for a vaccination or a treatment, and only for them',
    };
  }
  if (withdrawal) {
    const laysEggs = species === Species.POULTRY;
    const [asked, other] = laysEggs
      ? (['eggDays', 'milkDays'] as const)
      : (['milkDays', 'eggDays'] as const);
    if (withdrawal[asked] == null || withdrawal[other] != null) {
      return {
        field: withdrawal[asked] == null ? asked : other,
        rule: 'suitsSpecies',
        message: 'The withdrawal is for eggs with poultry, for milk otherwise',
      };
    }
  }
  return null;
}
