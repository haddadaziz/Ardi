import type { Species } from '../generated/prisma/enums.js';

const DAY = 86_400_000;

/**
 * Average days from the breeding to the birth. The sources are in docs/valeurs-elevage.md.
 * Cow: between the Holstein (279) and the Brown Swiss (287). Camel: the mean measured in
 * Algeria. It depends on the breed and the season: an estimate, not a deadline.
 */
const GESTATION_DAYS: Record<Exclude<Species, 'POULTRY'>, number> = {
  CATTLE: 283,
  CAMEL: 377,
  SHEEP: 150,
  GOAT: 150,
};

/** Null for poultry: their eggs are not followed one by one. */
export const gestationDaysOf = (species: Species): number | null =>
  species === 'POULTRY' ? null : GESTATION_DAYS[species];

/** The day on which the birth is expected. */
export const expectedBirthOf = (species: Species, bredOn: Date): Date =>
  new Date(bredOn.getTime() + (gestationDaysOf(species) ?? 0) * DAY);
