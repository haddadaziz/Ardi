import type { Crop } from '../generated/prisma/client.js';

/*
 * Orders of magnitude, to be checked with an agronomist. Sources:
 * - Length of the stages: FAO Irrigation and Drainage Paper 56, table 11, between its
 *   rows for the Mediterranean and for arid regions.
 * - Frost: FAO, Frost Protection: fundamentals, practice and economics, chapter 4.
 * - Months of the orchards, alfalfa, onion, olive and date palm: usual values, without
 *   a table of the FAO behind them.
 */

export const CROP_STAGES = [
  'DORMANT',
  'GROWING',
  'FLOWERING',
  'RIPENING',
] as const;
export type CropStage = (typeof CROP_STAGES)[number];

/** The crop in place, and the day it was sown: "2026-11-15". */
export type GrowingCrop = Pick<Crop, 'code'> & { sowingDate: string };

/** Months from 1 to 12. The first one can come after the last one, across the new year. */
type Months = [first: number, last: number];
type Calendar =
  /** Days after the sowing. Empty when the flowers do not matter. */
  | { flowersAfter?: number; ripensAfter?: number }
  | { flowering: Months; ripening: Months; dormant?: Months };

type CropNature = {
  calendar: Calendar;
  /** Temperature that starts to damage the plant, in °C. */
  frost: Record<Exclude<CropStage, 'DORMANT'>, number>;
  /** Low enough to be covered for a night. */
  canCover?: boolean;
};

const frost = (growing: number, flowering = growing, ripening = flowering) => ({
  GROWING: growing,
  FLOWERING: flowering,
  RIPENING: ripening,
});

const CEREAL = { flowersAfter: 120, ripensAfter: 160 };
const PULSE = { flowersAfter: 60, ripensAfter: 130 };

const NATURES: Record<string, CropNature> = {
  SOFT_WHEAT: { calendar: CEREAL, frost: frost(-9, -1, -2) },
  DURUM_WHEAT: { calendar: CEREAL, frost: frost(-9, -1, -2) },
  BARLEY: { calendar: CEREAL, frost: frost(-7, -1, -2) },
  CORN: {
    calendar: { flowersAfter: 65, ripensAfter: 110 },
    frost: frost(-2, -1, -2),
  },
  ALFALFA: { calendar: {}, frost: frost(-5) },
  FABA_BEAN: {
    calendar: { flowersAfter: 90, ripensAfter: 130 },
    frost: frost(-5, -2, -3),
  },
  CHICKPEA: { calendar: PULSE, frost: frost(-7, -2) },
  LENTIL: { calendar: PULSE, frost: frost(-7, -2) },
  TOMATO: {
    calendar: { flowersAfter: 70, ripensAfter: 110 },
    frost: frost(0),
    canCover: true,
  },
  PEPPER: {
    calendar: { flowersAfter: 65, ripensAfter: 105 },
    frost: frost(0),
    canCover: true,
  },
  POTATO: {
    calendar: { flowersAfter: 55, ripensAfter: 100 },
    frost: frost(-2, -1),
    canCover: true,
  },
  ONION: { calendar: {}, frost: frost(-3) },
  MELON: {
    calendar: { flowersAfter: 60, ripensAfter: 100 },
    frost: frost(-0.5, -0.5, -1),
    canCover: true,
  },
  SUGAR_BEET: { calendar: {}, frost: frost(-6) },
  // Flowers and fruits come together until the end.
  STRAWBERRY: {
    calendar: { flowersAfter: 60 },
    frost: frost(-2, -0.6),
    canCover: true,
  },
  OLIVE: {
    calendar: { flowering: [4, 5], ripening: [10, 12] },
    frost: frost(-7, -1, -1.4),
  },
  CITRUS: {
    calendar: { flowering: [3, 4], ripening: [11, 2] },
    frost: frost(-3, -2, -2),
  },
  ALMOND: {
    calendar: { flowering: [2, 3], ripening: [7, 8], dormant: [12, 1] },
    frost: frost(-1, -2),
  },
  GRAPEVINE: {
    calendar: { flowering: [4, 5], ripening: [7, 9], dormant: [12, 2] },
    frost: frost(-2),
  },
  DATE_PALM: {
    calendar: { flowering: [3, 4], ripening: [9, 11] },
    frost: frost(-7, -2),
  },
};

/** A crop added later without its nature: neither flowers nor frost are guessed. */
const UNKNOWN: CropNature = { calendar: {}, frost: frost(-2) };

const natureOf = ({ code }: GrowingCrop) => NATURES[code] ?? UNKNOWN;

const DAY = 86_400_000;

/** Null as long as the crop is not in the ground. Days read "2026-12-30". */
export function stageOn(crop: GrowingCrop, day: string): CropStage | null {
  const age = (Date.parse(day) - Date.parse(crop.sowingDate)) / DAY;
  if (age < 0) return null;
  const { calendar } = natureOf(crop);
  if ('flowering' in calendar) {
    const month = Number(day.slice(5, 7));
    if (isWithin(month, calendar.flowering)) return 'FLOWERING';
    if (isWithin(month, calendar.ripening)) return 'RIPENING';
    if (calendar.dormant && isWithin(month, calendar.dormant)) return 'DORMANT';
    return 'GROWING';
  }
  const { flowersAfter = Infinity, ripensAfter = Infinity } = calendar;
  if (age >= ripensAfter) return 'RIPENING';
  return age >= flowersAfter ? 'FLOWERING' : 'GROWING';
}

/** Null for a tree that sleeps: the frosts of Morocco do not harm it. */
export const frostLimit = (crop: GrowingCrop, stage: CropStage) =>
  stage === 'DORMANT' ? null : natureOf(crop).frost[stage];

export const canCover = (crop: GrowingCrop) => natureOf(crop).canCover === true;

const isWithin = (month: number, [first, last]: Months) =>
  first <= last
    ? month >= first && month <= last
    : month >= first || month <= last;
