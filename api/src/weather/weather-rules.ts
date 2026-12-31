import type {
  IrrigationType,
  SeverityLevel,
  Species,
  TaskType,
} from '../generated/prisma/client.js';
import {
  canCover,
  type CropStage,
  frostLimit,
  type GrowingCrop,
  stageOn,
} from './crop-stages.js';
import type { ForecastDay } from './open-meteo.client.js';

export const ALERT_TYPES = [
  'RAIN',
  'HEATWAVE',
  'LATE_FROST',
  'STRONG_WIND',
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const WEATHER_ADVICE = [
  'SUSPEND_IRRIGATION',
  'DRAIN',
  'HARVEST_BEFORE',
  'COOL_BY_IRRIGATION',
  'KEEP_SOIL_COVERED',
  'COVER_PLANTS',
  'SPRINKLE_AT_NIGHT',
  'WATER_BEFORE_FROST',
  'WATCH_FROST',
  'SECURE_COVERS',
  'DELAY_TREATMENT',
  'WATER_ANIMALS',
  'VENTILATE',
] as const;
export type WeatherAdvice = (typeof WEATHER_ADVICE)[number];

export type PlannedTask = {
  id: string;
  title: string;
  type: TaskType;
  /** "2026-12-30". */
  scheduledDate: string;
};

export type WeatherAlert = {
  type: AlertType;
  severity: SeverityLevel;
  from: string;
  to: string;
  /** The worst of these days: mm of rain in all, °C, or km/h. */
  value: number;
  /** On the worst day. Empty for a building. */
  stage: CropStage | null;
  advice: WeatherAdvice[];
  /** Planned works that this weather disturbs. */
  tasks: Pick<PlannedTask, 'id' | 'title' | 'scheduledDate'>[];
};

/*
 * Thresholds of Ardi, to be checked with an agronomist and a veterinarian. Only the heat
 * of 38 °C comes from the specification.
 */
const RAIN = { LOW: 5, MEDIUM: 20, HIGH: 40 };
/** %. */
const LIKELY_RAIN = 50;
const HEAT = { MEDIUM: 38, HIGH: 42 };
/** Poultry cannot sweat: fewer eggs from 32 to 35 °C, deaths near 38 °C. */
const POULTRY_HEAT = { MEDIUM: 35, HIGH: 38 };
const GUSTS = { MEDIUM: 60, HIGH: 80 };
/** On a clear night, the plant is colder than the air of the forecast. */
const FROST_MARGIN = 2;

type Hit = {
  date: string;
  severity: SeverityLevel;
  value: number;
  stage: CropStage | null;
};

export type FieldPlace = {
  crop: GrowingCrop | null;
  irrigationSystem: IrrigationType;
  tasks: PlannedTask[];
  /** End of the pre-harvest interval (DAR) of a treatment, while it runs. */
  harvestFrom: string | null;
};

/** What the days to come threaten on a parcel. Without a crop, there is nothing to protect. */
export function alertsOfParcel(
  days: ForecastDay[],
  { crop, irrigationSystem, tasks, harvestFrom }: FieldPlace,
): WeatherAlert[] {
  if (!crop) return [];
  const isIrrigated = irrigationSystem !== 'RAINFED';
  const find = (levelOf: (day: ForecastDay, stage: CropStage) => Level) =>
    groupDays(
      days.map((day) => {
        const stage = stageOn(crop, day.date);
        const level = stage && levelOf(day, stage);
        return level ? { date: day.date, stage, ...level } : null;
      }),
    );

  const rain = find(({ rain, rainChance }) => {
    // A small rain is only good news where nobody irrigates.
    const lowest = isIrrigated ? RAIN.LOW : RAIN.MEDIUM;
    if (rain < lowest || rainChance < LIKELY_RAIN) return null;
    return { value: rain, severity: 'LOW' };
  }).map((hits): WeatherAlert => {
    // Rains that follow each other add up in the soil.
    const total = round(hits.reduce((sum, { value }) => sum + value, 0));
    const severity = severityOf(total, RAIN) ?? 'LOW';
    const alert = { ...summarize('RAIN', hits), value: total, severity };
    const advice: WeatherAdvice[] = [];
    if (isIrrigated) advice.push('SUSPEND_IRRIGATION');
    if (severity !== 'LOW') advice.push('DRAIN');
    // Never against the DAR: at least one allowed day must come before the rain.
    const canHarvest = harvestFrom === null || harvestFrom < alert.from;
    if (alert.stage === 'RIPENING' && canHarvest) advice.push('HARVEST_BEFORE');
    return {
      ...alert,
      advice,
      // Water given the day before a rain is lost, and a treatment is washed away.
      tasks: disturbed(tasks, ['IRRIGATION', 'PHYTO_TREATMENT'], alert, 1),
    };
  });

  const heat = find(({ max }, stage) => {
    const severity = severityOf(max, HEAT);
    // The flowers fall first.
    return (
      severity && {
        value: max,
        severity: stage === 'FLOWERING' ? 'HIGH' : severity,
      }
    );
  }).map((hits): WeatherAlert => {
    const alert = summarize('HEATWAVE', hits);
    return {
      ...alert,
      advice: [
        isIrrigated ? 'COOL_BY_IRRIGATION' : 'KEEP_SOIL_COVERED',
        'DELAY_TREATMENT',
      ],
      tasks: disturbed(tasks, ['PHYTO_TREATMENT'], alert),
    };
  });

  const cold = find(({ min }, stage) => {
    const limit = frostLimit(crop, stage);
    if (limit === null || min > limit + FROST_MARGIN) return null;
    return { value: min, severity: min <= limit ? 'HIGH' : 'MEDIUM' };
  }).map((hits): WeatherAlert => {
    const alert = summarize('LATE_FROST', hits, Math.min);
    const advice: WeatherAdvice[] = [];
    if (canCover(crop)) advice.push('COVER_PLANTS');
    if (irrigationSystem === 'SPRINKLER') advice.push('SPRINKLE_AT_NIGHT');
    else if (isIrrigated) advice.push('WATER_BEFORE_FROST');
    if (advice.length === 0) advice.push('WATCH_FROST');
    return { ...alert, advice };
  });

  const wind = find(({ gusts }) => {
    const severity = severityOf(gusts, GUSTS);
    return severity && { value: gusts, severity };
  }).map((hits): WeatherAlert => {
    const alert = summarize('STRONG_WIND', hits);
    return {
      ...alert,
      advice: ['SECURE_COVERS', 'DELAY_TREATMENT'],
      tasks: disturbed(tasks, ['PHYTO_TREATMENT'], alert),
    };
  });

  return sortAlerts([...rain, ...heat, ...cold, ...wind]);
}

/** Only the heat, for the animals inside. An empty building needs nothing. */
export function alertsOfBuilding(
  days: ForecastDay[],
  species: Species[],
): WeatherAlert[] {
  if (species.length === 0) return [];
  const limits = species.includes('POULTRY') ? POULTRY_HEAT : HEAT;
  const groups = groupDays(
    days.map(({ date, max }) => {
      const severity = severityOf(max, limits);
      return severity && { date, value: max, severity, stage: null };
    }),
  );
  return groups.map((hits) => ({
    ...summarize('HEATWAVE', hits),
    advice: ['WATER_ANIMALS', 'VENTILATE'],
  }));
}

type Level = Pick<Hit, 'severity' | 'value'> | null;

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;

function severityOf(
  value: number,
  limits: Partial<Record<SeverityLevel, number>>,
): SeverityLevel | null {
  return (
    SEVERITIES.findLast((level) => value >= (limits[level] ?? Infinity)) ?? null
  );
}

/** Days that follow each other make a single alert. */
function groupDays(days: (Hit | null)[]): Hit[][] {
  const groups: Hit[][] = [];
  days.forEach((hit, index) => {
    if (!hit) return;
    if (index > 0 && days[index - 1]) groups.at(-1)!.push(hit);
    else groups.push([hit]);
  });
  return groups;
}

function summarize(
  type: AlertType,
  hits: Hit[],
  worstOf: (...values: number[]) => number = Math.max,
): WeatherAlert {
  const value = worstOf(...hits.map(({ value }) => value));
  return {
    type,
    severity: SEVERITIES.findLast((level) =>
      hits.some(({ severity }) => severity === level),
    )!,
    from: hits[0].date,
    to: hits.at(-1)!.date,
    value,
    stage: hits.find((hit) => hit.value === value)!.stage,
    advice: [],
    tasks: [],
  };
}

const DAY = 86_400_000;

function disturbed(
  tasks: PlannedTask[],
  types: TaskType[],
  { from, to }: Pick<WeatherAlert, 'from' | 'to'>,
  daysBefore = 0,
): WeatherAlert['tasks'] {
  const first = new Date(Date.parse(from) - daysBefore * DAY)
    .toISOString()
    .slice(0, 10);
  return tasks
    .filter(
      ({ type, scheduledDate }) =>
        types.includes(type) && scheduledDate >= first && scheduledDate <= to,
    )
    .map(({ id, title, scheduledDate }) => ({ id, title, scheduledDate }));
}

/** The next one first, and the gravest first on the same day. */
const sortAlerts = (alerts: WeatherAlert[]) =>
  alerts.sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity),
  );

const round = (value: number) => Math.round(value * 10) / 10;
