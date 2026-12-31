import type { Species } from '../generated/prisma/enums.js';

const DAY = 86_400_000;

/**
 * Average days from the breeding to the birth. Merck Veterinary Manual: 9 months for a
 * cow, 150 days for a ewe or a goat, 365 to 400 for a camel. The exact values for the cow
 * and the camel are choices of Ardi, that a veterinarian must confirm.
 */
const GESTATION_DAYS: Record<Exclude<Species, 'POULTRY'>, number> = {
  CATTLE: 283,
  CAMEL: 385,
  SHEEP: 150,
  GOAT: 150,
};

/** Null for poultry: their eggs are not followed one by one. */
export const gestationDaysOf = (species: Species): number | null =>
  species === 'POULTRY' ? null : GESTATION_DAYS[species];

/** The day on which the birth is expected. */
export const expectedBirthOf = (species: Species, bredOn: Date): Date =>
  new Date(bredOn.getTime() + (gestationDaysOf(species) ?? 0) * DAY);
