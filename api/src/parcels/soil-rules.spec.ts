import {
  diagnoseSoil,
  type SoilCrop,
  type SoilPlace,
  type SoilValues,
} from './soil-rules.js';

const TOMATO: SoilCrop = {
  code: 'TOMATO',
  family: 'Solanaceae',
  phMin: 6,
  phMax: 7,
  needN: 180,
  needP: 80,
  needK: 280,
  maxSalinityEC: 2.5,
};
const BARLEY = {
  ...TOMATO,
  code: 'BARLEY',
  family: 'Poaceae',
  maxSalinityEC: 8,
};
const FABA = { ...TOMATO, code: 'FABA', family: 'Fabaceae', needN: 30 };

const PLACE: SoilPlace = {
  soilType: 'HAMRI',
  irrigationSystem: 'DRIP',
  areaHectares: 2,
};
/** Suits a tomato in every way. */
const GOOD: SoilValues = {
  ph: 6.5,
  nitrogenN: 43,
  phosphorusP: 40,
  potassiumK: 350,
  organicMatter: 2.5,
  salinityEC: 1,
  salinityMethod: 'SATURATED_PASTE',
};

const diagnose = (
  values: Partial<SoilValues> = {},
  crop: SoilCrop | null = TOMATO,
  place: Partial<SoilPlace> = {},
) => diagnoseSoil({ ...GOOD, ...values }, crop, { ...PLACE, ...place });
const measureOf = (name: string, ...input: Parameters<typeof diagnose>) =>
  diagnose(...input).measures.find((measure) => measure.name === name);
const kinds = (...input: Parameters<typeof diagnose>) =>
  diagnose(...input).advice.map(({ kind }) => kind);

describe('soil diagnosis', () => {
  it('asks for nothing on a rich and healthy soil', () => {
    const { level, advice } = diagnose();
    expect(level).toBe('GOOD');
    expect(advice).toEqual([]);
  });

  it('compares the pH with the crop', () => {
    expect(measureOf('PH', { ph: 7 })).toMatchObject({ status: 'OK' });
    expect(measureOf('PH', { ph: 7.1 })).toMatchObject({
      status: 'HIGH',
      level: 'WATCH',
      min: 6,
      max: 7,
    });
    expect(diagnose({ ph: 8.1 }).level).toBe('POOR');
    expect(kinds({ ph: 8.1 })).toEqual(['ACIDIFY']);
    expect(kinds({ ph: 5.8 })).toEqual(['LIME']);
  });

  it('subtracts the nitrogen of the soil from the need of the crop', () => {
    // 180 - 14 x 4.2 = 121 kg/ha
    expect(diagnose({ nitrogenN: 14 }).advice).toEqual([
      { kind: 'NITROGEN', dosePerHectare: 120, dose: 240 },
    ]);
    expect(measureOf('NITROGEN', { nitrogenN: 14 })?.level).toBe('WATCH');
    // Half of the need is there: no alert, but the rest is still to be brought.
    expect(measureOf('NITROGEN', { nitrogenN: 30 })?.level).toBe('GOOD');
    expect(kinds({ nitrogenN: 30 })).toEqual(['NITROGEN']);
  });

  it('never gives nitrogen to a legume', () => {
    expect(kinds({ nitrogenN: 0 }, FABA)).toEqual([]);
    expect(measureOf('NITROGEN', { nitrogenN: 0 }, FABA)?.level).toBe('GOOD');
  });

  it('feeds a poor soil more, an average one as much as needed, a rich one not', () => {
    const doseAt = (phosphorusP: number) =>
      diagnose({ phosphorusP }).advice.at(0)?.dosePerHectare;
    expect(doseAt(10)).toBe(95);
    expect(doseAt(17.5)).toBe(80);
    expect(doseAt(35.1)).toBeUndefined();
    expect(diagnose({ phosphorusP: 5 }).level).toBe('POOR');
    expect(diagnose({ potassiumK: 200 }).advice).toEqual([
      { kind: 'POTASSIUM', dosePerHectare: 335, dose: 670 },
    ]);
  });

  it('advises manure below 2 % of organic matter', () => {
    expect(diagnose({ organicMatter: 1.4 })).toMatchObject({
      level: 'WATCH',
      advice: [
        { kind: 'ORGANIC_MATTER', dosePerHectare: 20_000, dose: 40_000 },
      ],
    });
    expect(diagnose({ organicMatter: 0.9 }).level).toBe('POOR');
  });

  it('judges the salinity by the tolerance of the crop', () => {
    expect(measureOf('SALINITY', { salinityEC: 4 })?.level).toBe('WATCH');
    expect(measureOf('SALINITY', { salinityEC: 5.1 })?.level).toBe('POOR');
    expect(measureOf('SALINITY', { salinityEC: 5.1 }, BARLEY)?.level).toBe(
      'GOOD',
    );
  });

  it('washes the salts out only where there is water for it', () => {
    expect(kinds({ salinityEC: 4 })).toEqual(['LEACH_SALTS']);
    expect(
      kinds({ salinityEC: 4 }, TOMATO, { irrigationSystem: 'RAINFED' }),
    ).toEqual(['TOLERANT_CROP']);
  });

  it('converts a 1:5 extract, according to the soil', () => {
    const extract = { salinityEC: 0.5, salinityMethod: 'EXTRACT_1_5' } as const;
    const valueOn = (soilType: string) =>
      measureOf('SALINITY', extract, TOMATO, { soilType })?.value;
    expect(valueOn('RMEL')).toBe(7);
    expect(valueOn('HAMRI')).toBe(4.8);
    expect(valueOn('TIRS')).toBe(3.3);
  });

  it('still warns on a bare parcel, without any dose of fertilizer', () => {
    const { level, measures, advice } = diagnose(
      { ph: 8, phosphorusP: 10, nitrogenN: 5 },
      null,
    );
    expect(level).toBe('WATCH');
    expect(measures[1]).toMatchObject({ status: null, level: null });
    expect(advice).toEqual([
      { kind: 'ACIDIFY', dosePerHectare: null, dose: null },
      { kind: 'PHOSPHORUS', dosePerHectare: null, dose: null },
    ]);
  });
});
