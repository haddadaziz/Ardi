import type {
  Crop,
  IrrigationType,
  SalinityMethod,
} from '../generated/prisma/client.js';

/*
 * Common orders of magnitude, to be checked with an agronomist before real advice relies
 * on them. Sources:
 * - P2O5 and K2O: Badraoui et al., norms for irrigated wheat and sugar beet in the
 *   Doukkala (agrimaroc.net/intensificationagricole/10-badraoui.pdf).
 * - Salinity: tolerance of each crop, FAO Irrigation and Drainage Paper 29, table 4.
 * - pH and needs: table crops.
 */

/** What the rules read of an analysis. */
export type SoilValues = {
  ph: number;
  /** Mineral nitrogen, mg/kg. */
  nitrogenN: number;
  /** P2O5 by the Olsen method, mg/kg. */
  phosphorusP: number;
  /** Exchangeable K2O, mg/kg. */
  potassiumK: number;
  /** %. */
  organicMatter: number;
  /** dS/m. */
  salinityEC: number;
  salinityMethod: SalinityMethod;
};
export type SoilCrop = Pick<
  Crop,
  | 'code'
  | 'family'
  | 'phMin'
  | 'phMax'
  | 'needN'
  | 'needP'
  | 'needK'
  | 'maxSalinityEC'
>;
export type SoilPlace = {
  soilType: string;
  irrigationSystem: IrrigationType;
  areaHectares: number;
};

export const SOIL_LEVELS = ['GOOD', 'WATCH', 'POOR'] as const;
export type SoilLevel = (typeof SOIL_LEVELS)[number];

export const MEASURES = [
  'PH',
  'NITROGEN',
  'PHOSPHORUS',
  'POTASSIUM',
  'ORGANIC_MATTER',
  'SALINITY',
] as const;

export const MEASURE_STATUSES = ['LOW', 'OK', 'HIGH'] as const;

export type Measure = {
  name: (typeof MEASURES)[number];
  value: number;
  /** The range that suits the crop. An empty bound does not matter. */
  min: number | null;
  max: number | null;
  /** Empty for nitrogen without a crop: there is no need to compare it with. */
  status: (typeof MEASURE_STATUSES)[number] | null;
  level: SoilLevel | null;
};

export const ADVICE_KINDS = [
  'LEACH_SALTS',
  'TOLERANT_CROP',
  'LIME',
  'ACIDIFY',
  'ORGANIC_MATTER',
  'NITROGEN',
  'PHOSPHORUS',
  'POTASSIUM',
] as const;

export type Advice = {
  kind: (typeof ADVICE_KINDS)[number];
  /** Kilograms per hectare: N, P2O5, K2O, or manure. Empty when only a laboratory can tell. */
  dosePerHectare: number | null;
  /** Kilograms for the whole parcel. */
  dose: number | null;
};

export type Diagnosis = {
  level: SoilLevel;
  measures: Measure[];
  advice: Advice[];
};

/** Suits most crops, for a parcel without one. */
const ANY_CROP = { phMin: 6, phMax: 7.5, maxSalinityEC: 2 };

const LEGUMES = 'Fabaceae';
/** From mg/kg to kg/ha: the first 30 cm of a soil of 1.4 t/m3. */
const KG_PER_HECTARE = 4.2;
const PHOSPHORUS = { min: 17.5, max: 35 };
const POTASSIUM = { min: 225, max: 300 };
const ORGANIC_MATTER = { min: 2, max: null };
/** Raises the dose on a poor soil, until it is average again. */
const POOR_SOIL = 1.2;
const MANURE = 20_000;
const DOSE_STEP = 5;
/** A smaller dose of nitrogen is not worth a passage in the field. */
const SMALLEST_DOSE = 15;

/** A sandy soil holds less water, so its salts are more diluted in the 1:5 extract. */
const EXTRACT_FACTORS: Record<string, number> = { RMEL: 14, TIRS: 6.5 };
const LOAM_FACTOR = 9.5;

/** Compares an analysis with what a crop needs, and tells what to bring to the soil. */
export function diagnoseSoil(
  soil: SoilValues,
  crop: SoilCrop | null,
  place: SoilPlace,
): Diagnosis {
  const { phMin, phMax, maxSalinityEC } = crop ?? ANY_CROP;
  const { ph, nitrogenN, phosphorusP, potassiumK, organicMatter } = soil;
  const salinity = toSaturatedPaste(soil, place.soilType);

  const measures = [
    measure('PH', ph, { min: phMin, max: phMax }, () =>
      ph < phMin - 1 || ph > phMax + 1 ? 'POOR' : 'WATCH',
    ),
    measure('NITROGEN', nitrogenN, nitrogenRange(crop), whenLow('WATCH')),
    measure(
      'PHOSPHORUS',
      phosphorusP,
      PHOSPHORUS,
      whenLow(phosphorusP < PHOSPHORUS.min / 2 ? 'POOR' : 'WATCH'),
    ),
    measure(
      'POTASSIUM',
      potassiumK,
      POTASSIUM,
      whenLow(potassiumK < POTASSIUM.min / 2 ? 'POOR' : 'WATCH'),
    ),
    measure(
      'ORGANIC_MATTER',
      organicMatter,
      ORGANIC_MATTER,
      whenLow(organicMatter < ORGANIC_MATTER.min / 2 ? 'POOR' : 'WATCH'),
    ),
    measure('SALINITY', salinity, { min: null, max: maxSalinityEC }, () =>
      salinity > maxSalinityEC * 2 ? 'POOR' : 'WATCH',
    ),
  ];
  const levels = measures.map(({ level }) => level);
  return {
    level: levels.includes('POOR')
      ? 'POOR'
      : levels.includes('WATCH')
        ? 'WATCH'
        : 'GOOD',
    measures,
    advice: advise(measures, crop, place),
  };
}

type Range = Pick<Measure, 'min' | 'max'>;
type Status = NonNullable<Measure['status']>;

function measure(
  name: Measure['name'],
  value: number,
  { min, max }: Range,
  levelOf: (status: Status) => SoilLevel,
): Measure {
  if (min === null && max === null) {
    return { name, value, min, max, status: null, level: null };
  }
  const status =
    min !== null && value < min
      ? 'LOW'
      : max !== null && value > max
        ? 'HIGH'
        : 'OK';
  const level = status === 'OK' ? 'GOOD' : levelOf(status);
  return { name, value, min, max, status, level };
}

/** A soil rich in a nutrient is good news: only a lack of it is a problem. */
const whenLow = (level: SoilLevel) => (status: Status) =>
  status === 'LOW' ? level : 'GOOD';

/** From half of the need to the whole need. A legume takes its nitrogen from the air. */
function nitrogenRange(crop: SoilCrop | null): Range {
  if (!crop) return { min: null, max: null };
  const need = crop.needN / KG_PER_HECTARE;
  return {
    min: crop.family === LEGUMES ? null : Math.round(need / 2),
    max: Math.round(need),
  };
}

/** The tolerance of the crops is given for the saturated paste. */
export function toSaturatedPaste(
  { salinityEC, salinityMethod }: SoilValues,
  soilType: string,
): number {
  if (salinityMethod === 'SATURATED_PASTE') return salinityEC;
  return round(salinityEC * (EXTRACT_FACTORS[soilType] ?? LOAM_FACTOR), 1);
}

/** The salts and the pH first: fertilizer is wasted as long as they block the roots. */
function advise(
  measures: Measure[],
  crop: SoilCrop | null,
  { irrigationSystem, areaHectares }: SoilPlace,
): Advice[] {
  const { PH, NITROGEN, PHOSPHORUS, POTASSIUM, ORGANIC_MATTER, SALINITY } =
    Object.fromEntries(measures.map((item) => [item.name, item])) as Record<
      Measure['name'],
      Measure
    >;
  const advice: Advice[] = [];
  const add = (kind: Advice['kind'], perHectare: number | null = null) =>
    advice.push({
      kind,
      dosePerHectare: perHectare,
      dose: perHectare && toStep(perHectare * areaHectares),
    });

  if (SALINITY.status === 'HIGH') {
    // Only irrigation water can carry the salts below the roots.
    add(irrigationSystem === 'RAINFED' ? 'TOLERANT_CROP' : 'LEACH_SALTS');
  }
  if (PH.status === 'LOW') add('LIME');
  if (PH.status === 'HIGH') add('ACIDIFY');
  if (ORGANIC_MATTER.status === 'LOW') add('ORGANIC_MATTER', MANURE);

  if (crop && crop.family !== LEGUMES) {
    const missing = toStep(crop.needN - NITROGEN.value * KG_PER_HECTARE);
    if (missing >= SMALLEST_DOSE) add('NITROGEN', missing);
  }
  for (const [{ name, status }, need] of [
    [PHOSPHORUS, crop?.needP],
    [POTASSIUM, crop?.needK],
  ] as const) {
    const kind = name as 'PHOSPHORUS' | 'POTASSIUM';
    const isPoor = status === 'LOW';
    if (need) {
      if (status !== 'HIGH') add(kind, toStep(need * (isPoor ? POOR_SOIL : 1)));
    } else if (isPoor) add(kind);
  }
  return advice;
}

const toStep = (kilograms: number) =>
  Math.round(kilograms / DOSE_STEP) * DOSE_STEP;

const round = (value: number, digits: number) => Number(value.toFixed(digits));
