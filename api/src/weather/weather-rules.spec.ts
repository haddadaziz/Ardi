import type { ForecastDay } from './open-meteo.client.js';
import {
  alertsOfBuilding,
  alertsOfParcel,
  type FieldPlace,
  type PlannedTask,
} from './weather-rules.js';

const calm = {
  weatherCode: 1,
  min: 10,
  max: 22,
  rain: 0,
  rainChance: 0,
  gusts: 20,
};

/** Days from 1 January 2027. */
const daysOf = (...changes: Partial<ForecastDay>[]): ForecastDay[] =>
  changes.map((change, index) => ({
    ...calm,
    date: `2027-01-0${index + 1}`,
    ...change,
  }));

const wet = (rain: number) => ({ rain, rainChance: 90 });

const tomatoes: FieldPlace = {
  crop: { code: 'TOMATO', sowingDate: '2026-12-10' },
  irrigationSystem: 'DRIP',
  tasks: [],
  harvestFrom: null,
};
const wheat: FieldPlace = {
  crop: { code: 'SOFT_WHEAT', sowingDate: '2026-11-15' },
  irrigationSystem: 'RAINFED',
  tasks: [],
  harvestFrom: null,
};
const task = (type: PlannedTask['type'], day: number): PlannedTask => ({
  id: `${type}-${day}`,
  title: type,
  type,
  scheduledDate: `2027-01-0${day}`,
});

describe('Weather alerts of a parcel', () => {
  it('stay silent on calm days, and without a crop in the ground', () => {
    const storm = daysOf({ ...wet(60), min: -5, max: 45, gusts: 100 });
    expect(alertsOfParcel(daysOf({}, {}), tomatoes)).toEqual([]);
    expect(alertsOfParcel(storm, { ...tomatoes, crop: null })).toEqual([]);
    expect(
      alertsOfParcel(storm, {
        ...tomatoes,
        crop: { code: 'TOMATO', sowingDate: '2027-02-01' },
      }),
    ).toEqual([]);
  });

  it('suspend the irrigation before the rain, and add up the days in a row', () => {
    const [alert, ...others] = alertsOfParcel(
      daysOf({}, {}, wet(8.2), wet(14.1), {}),
      {
        ...tomatoes,
        tasks: [
          task('IRRIGATION', 1),
          task('IRRIGATION', 2),
          task('PHYTO_TREATMENT', 4),
          task('WEEDING', 3),
          task('IRRIGATION', 5),
        ],
      },
    );
    expect(others).toEqual([]);
    expect(alert).toMatchObject({
      type: 'RAIN',
      severity: 'MEDIUM',
      from: '2027-01-03',
      to: '2027-01-04',
      value: 22.3,
      advice: ['SUSPEND_IRRIGATION', 'DRAIN'],
    });
    expect(alert.tasks.map(({ id }) => id)).toEqual([
      'IRRIGATION-2',
      'PHYTO_TREATMENT-4',
    ]);
  });

  it('ignore an unlikely rain, and a small one where nobody irrigates', () => {
    expect(
      alertsOfParcel(daysOf({ rain: 30, rainChance: 30 }), tomatoes),
    ).toEqual([]);
    expect(alertsOfParcel(daysOf(wet(10)), tomatoes)).toHaveLength(1);
    expect(alertsOfParcel(daysOf(wet(10)), wheat)).toEqual([]);
    expect(alertsOfParcel(daysOf(wet(45)), wheat)).toMatchObject([
      { severity: 'HIGH', advice: ['DRAIN'] },
    ]);
  });

  it.each([
    ['without a treatment', null, true],
    ['once the DAR is over before the rain', '2027-01-02', true],
    ['while the DAR runs until the rain', '2027-01-03', false],
    ['while the DAR runs after the rain', '2027-01-09', false],
  ])('advise to harvest what is ripe %s', (_, harvestFrom, expected) => {
    const [{ stage, advice }] = alertsOfParcel(daysOf({}, {}, wet(12)), {
      ...tomatoes,
      crop: { code: 'TOMATO', sowingDate: '2026-08-25' },
      harvestFrom,
    });
    expect(stage).toBe('RIPENING');
    expect(advice.includes('HARVEST_BEFORE')).toBe(expected);
  });

  it('refresh the crop from 38 °C, above all in flower', () => {
    expect(alertsOfParcel(daysOf({ max: 37.9 }), tomatoes)).toEqual([]);
    expect(alertsOfParcel(daysOf({ max: 38 }), tomatoes)).toMatchObject([
      {
        type: 'HEATWAVE',
        severity: 'MEDIUM',
        advice: ['COOL_BY_IRRIGATION', 'DELAY_TREATMENT'],
      },
    ]);
    const inFlower = { code: 'TOMATO', sowingDate: '2026-10-15' };
    expect(
      alertsOfParcel(daysOf({ max: 39 }), { ...tomatoes, crop: inFlower }),
    ).toMatchObject([{ severity: 'HIGH', stage: 'FLOWERING' }]);
    expect(alertsOfParcel(daysOf({ max: 43 }), wheat)).toMatchObject([
      { severity: 'HIGH', advice: ['KEEP_SOIL_COVERED', 'DELAY_TREATMENT'] },
    ]);
  });

  it('judge a frost by the crop and its stage', () => {
    const cold = daysOf({ min: 1.5 }, { min: -0.4 });
    expect(alertsOfParcel(cold, tomatoes)).toMatchObject([
      {
        type: 'LATE_FROST',
        severity: 'HIGH',
        to: '2027-01-02',
        value: -0.4,
        advice: ['COVER_PLANTS', 'WATER_BEFORE_FROST'],
      },
    ]);
    // Young wheat does not mind, wheat in flower does.
    expect(alertsOfParcel(cold, wheat)).toEqual([]);
    const early = { code: 'SOFT_WHEAT', sowingDate: '2026-08-25' };
    expect(alertsOfParcel(cold, { ...wheat, crop: early })).toMatchObject([
      { severity: 'MEDIUM', advice: ['WATCH_FROST'] },
    ]);
  });

  it('warn of the wind, and separate days that do not follow each other', () => {
    expect(
      alertsOfParcel(daysOf({ gusts: 65 }, {}, { gusts: 85 }), {
        ...wheat,
        tasks: [task('PHYTO_TREATMENT', 2), task('PHYTO_TREATMENT', 3)],
      }),
    ).toMatchObject([
      { type: 'STRONG_WIND', severity: 'MEDIUM', to: '2027-01-01', tasks: [] },
      {
        severity: 'HIGH',
        from: '2027-01-03',
        tasks: [{ id: 'PHYTO_TREATMENT-3' }],
      },
    ]);
  });

  it('put the next one first, then the gravest', () => {
    const alerts = alertsOfParcel(
      daysOf({}, { gusts: 62, ...wet(50) }, { max: 40 }),
      tomatoes,
    );
    expect(alerts.map(({ type }) => type)).toEqual([
      'RAIN',
      'STRONG_WIND',
      'HEATWAVE',
    ]);
  });
});

describe('Weather alerts of a building', () => {
  it('protect the animals from the heat, poultry sooner', () => {
    const hot = daysOf({ max: 36 });
    expect(alertsOfBuilding(hot, ['CATTLE'])).toEqual([]);
    expect(alertsOfBuilding(hot, ['CATTLE', 'POULTRY'])).toMatchObject([
      {
        type: 'HEATWAVE',
        severity: 'MEDIUM',
        advice: ['WATER_ANIMALS', 'VENTILATE'],
      },
    ]);
    expect(alertsOfBuilding(daysOf({ max: 45 }), [])).toEqual([]);
  });
});
