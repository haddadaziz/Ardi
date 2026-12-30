import type { Crop } from '../generated/prisma/client.js';

/** The rotation rules only read these. */
export type RotationCrop = Pick<
  Crop,
  'code' | 'name' | 'family' | 'isPerennial' | 'growsRainfed'
>;
export type RotationSeason = {
  crop: RotationCrop;
  sowingDate: Date;
  endDate: Date | null;
};

export type RotationAlert = {
  /** The same crop as the season before, or only a crop of the same family. */
  kind: 'SAME_CROP' | 'SAME_FAMILY';
  /** Seasons in a row, this one included. */
  seasons: number;
};

export type SuggestionReason =
  'FIXES_NITROGEN' | 'USES_NITROGEN' | 'OTHER_FAMILY';

export type NextCrop = {
  crop: RotationCrop;
  alert: RotationAlert | null;
};

export type Suggestion = { crop: RotationCrop; reason: SuggestionReason };

const LEGUMES = 'Fabaceae';
const CEREALS = 'Poaceae';
const MAX_SUGGESTIONS = 3;
/** A parcel left without crop for a whole year has rested: the count starts again. */
const REST = 365 * 86_400_000;

/**
 * Compares a crop with the ones that came before it, the latest first. An orchard
 * stays in place for years, so it never raises an alert.
 */
export function findRotationAlert(
  { crop, sowingDate }: Pick<RotationSeason, 'crop' | 'sowingDate'>,
  before: RotationSeason[],
): RotationAlert | null {
  if (crop.isPerennial) return null;
  const inARow = withoutRest(sowingDate, before);
  const countWhile = (isAlike: (other: RotationCrop) => boolean) => {
    const end = inARow.findIndex((season) => !isAlike(season.crop));
    return 1 + (end === -1 ? inARow.length : end);
  };

  const sameCrop = countWhile(({ code }) => code === crop.code);
  if (sameCrop > 1) return { kind: 'SAME_CROP', seasons: sameCrop };
  const sameFamily = countWhile(({ family }) => family === crop.family);
  if (sameFamily > 1) return { kind: 'SAME_FAMILY', seasons: sameFamily };
  return null;
}

/** The seasons that follow each other without a year of rest, back from a day. */
function withoutRest(day: Date, before: RotationSeason[]): RotationSeason[] {
  let next = day;
  const end = before.findIndex((season) => {
    const isRested =
      season.endDate !== null &&
      next.getTime() - season.endDate.getTime() >= REST;
    next = season.sowingDate;
    return isRested;
  });
  return end === -1 ? before : before.slice(0, end);
}

/**
 * Up to three crops for the next season: legumes, which bring nitrogen back to the
 * soil, or cereals after a legume, which make use of it. Then the other families.
 */
export function suggestCrops(
  crops: RotationCrop[],
  seasons: RotationSeason[],
  isRainfed: boolean,
  day: Date,
): Suggestion[] {
  const previous = seasons.at(0);
  if (!previous) return [];
  const isAfterLegume = previous.crop.family === LEGUMES;
  const best = isAfterLegume ? CEREALS : LEGUMES;
  const lastGrown = (crop: RotationCrop) => {
    const index = seasons.findIndex((season) => season.crop.code === crop.code);
    return index === -1 ? Infinity : index;
  };

  return crops
    .filter(
      (crop) =>
        !crop.isPerennial &&
        crop.family !== previous.crop.family &&
        (crop.growsRainfed || !isRainfed) &&
        !findRotationAlert({ crop, sowingDate: day }, seasons),
    )
    .sort(
      (a, b) =>
        Number(b.family === best) - Number(a.family === best) ||
        // The crops absent for the longest time first.
        compare(lastGrown(b), lastGrown(a)) ||
        a.name.localeCompare(b.name, 'fr'),
    )
    .slice(0, MAX_SUGGESTIONS)
    .map((crop) => ({
      crop,
      reason:
        crop.family !== best
          ? 'OTHER_FAMILY'
          : isAfterLegume
            ? 'USES_NITROGEN'
            : 'FIXES_NITROGEN',
    }));
}

/** Also for two infinite numbers, whose difference is not a number. */
const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
