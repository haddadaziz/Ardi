import { findCareProblem } from './care-rules.js';

const TREATMENT = {
  categories: ['VETERINARY'],
  durationDays: 5,
  dosage: '1 mL pour 10 kg',
  withdrawal: { meatDays: 28, milkDays: 4 },
} as const;
const NOTHING = {
  categories: [],
  durationDays: null,
  dosage: null,
  withdrawal: null,
};

const problemOf = (
  type: Parameters<typeof findCareProblem>[0],
  species: Parameters<typeof findCareProblem>[1],
  work: object,
) =>
  findCareProblem(type, species, { ...NOTHING, ...work } as Parameters<
    typeof findCareProblem
  >[2])?.field ?? null;

describe('Rules of the cares', () => {
  it('accepts a complete treatment, even without any day to wait', () => {
    expect(problemOf('VET_TREATMENT', 'CATTLE', TREATMENT)).toBeNull();
    expect(
      problemOf('VET_TREATMENT', 'POULTRY', {
        ...TREATMENT,
        withdrawal: { meatDays: 0, eggDays: 0 },
      }),
    ).toBeNull();
  });

  it('accepts a vaccine that does not come from the stock', () => {
    const withdrawal = { meatDays: 0, eggDays: 0 };
    expect(problemOf('VACCINATION', 'POULTRY', { withdrawal })).toBeNull();
  });

  it('accepts a visit, and leaves the works without product alone', () => {
    expect(problemOf('VET_VISIT', 'SHEEP', {})).toBeNull();
    expect(problemOf('WEEDING', null, {})).toBeNull();
  });

  it.each([
    ['without product', { categories: ['FEED'] }, 'inputs'],
    ['without duration', { durationDays: null }, 'durationDays'],
    ['without dose', { dosage: null }, 'dosage'],
    ['without withdrawal', { withdrawal: null }, 'withdrawal'],
    ['without milk', { withdrawal: { meatDays: 28 } }, 'milkDays'],
    [
      'with eggs',
      { withdrawal: { meatDays: 28, milkDays: 4, eggDays: 0 } },
      'eggDays',
    ],
  ])('refuses the treatment of a cow %s', (_, work, field) => {
    expect(
      problemOf('VET_TREATMENT', 'CATTLE', { ...TREATMENT, ...work }),
    ).toBe(field);
  });

  it('refuses a veterinary product or a withdrawal in any other work', () => {
    const categories = ['VETERINARY'];
    expect(problemOf('OTHER', 'SHEEP', { categories })).toBe('inputs');
    expect(problemOf('VET_VISIT', 'SHEEP', { categories })).toBe('inputs');
    expect(
      problemOf('CLEANING', 'SHEEP', { withdrawal: TREATMENT.withdrawal }),
    ).toBe('withdrawal');
  });
});
