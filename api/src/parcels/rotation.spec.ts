import {
  findRotationAlert,
  type RotationCrop,
  type RotationSeason,
  suggestCrops,
} from './rotation.js';

const crop = (
  code: string,
  family: string,
  { isPerennial = false, growsRainfed = false } = {},
): RotationCrop => ({ code, name: code, family, isPerennial, growsRainfed });

const WHEAT = crop('WHEAT', 'Poaceae', { growsRainfed: true });
const BARLEY = crop('BARLEY', 'Poaceae', { growsRainfed: true });
const FABA = crop('FABA', 'Fabaceae', { growsRainfed: true });
const LENTIL = crop('LENTIL', 'Fabaceae', { growsRainfed: true });
const ALFALFA = crop('ALFALFA', 'Fabaceae');
const TOMATO = crop('TOMATO', 'Solanaceae');
const OLIVE = crop('OLIVE', 'Oleaceae', {
  isPerennial: true,
  growsRainfed: true,
});
const CROPS = [WHEAT, BARLEY, FABA, LENTIL, ALFALFA, TOMATO, OLIVE];

/** Sown in November, harvested in June of the next year. */
const sown = (year: number, crop: RotationCrop): RotationSeason => ({
  crop,
  sowingDate: new Date(`${year}-11-15`),
  endDate: new Date(`${year + 1}-06-20`),
});
const next = (crop: RotationCrop) => ({
  crop,
  sowingDate: new Date('2026-11-15'),
});

describe('rotation alert', () => {
  it('counts the seasons of the same crop', () => {
    expect(findRotationAlert(next(WHEAT), [])).toBeNull();
    expect(findRotationAlert(next(WHEAT), [sown(2025, WHEAT)])).toEqual({
      kind: 'SAME_CROP',
      seasons: 2,
    });
    const before = [
      sown(2025, WHEAT),
      sown(2024, WHEAT),
      sown(2023, FABA),
      sown(2022, WHEAT),
    ];
    expect(findRotationAlert(next(WHEAT), before)?.seasons).toBe(3);
  });

  it('is milder for another crop of the same family', () => {
    const before = [sown(2025, BARLEY), sown(2024, WHEAT), sown(2023, FABA)];
    expect(findRotationAlert(next(WHEAT), before)).toEqual({
      kind: 'SAME_FAMILY',
      seasons: 3,
    });
  });

  it('is silent for a rotation, and after a year of rest', () => {
    const rotation = [sown(2025, FABA), sown(2024, WHEAT)];
    expect(findRotationAlert(next(WHEAT), rotation)).toBeNull();
    expect(findRotationAlert(next(WHEAT), [sown(2024, WHEAT)])).toBeNull();
    // The rest is older: only the seasons since then count.
    const before = [sown(2025, WHEAT), sown(2023, WHEAT)];
    expect(findRotationAlert(next(WHEAT), before)?.seasons).toBe(2);
  });

  it('never concerns an orchard', () => {
    expect(findRotationAlert(next(OLIVE), [sown(2025, OLIVE)])).toBeNull();
  });
});

describe('rotation suggestions', () => {
  const day = new Date('2026-07-01');
  const suggest = (seasons: RotationSeason[], isRainfed = false) =>
    suggestCrops(CROPS, seasons, isRainfed, day).map(
      ({ crop, reason }) => `${crop.code} ${reason}`,
    );

  it('starts with legumes, the ones absent for the longest time first', () => {
    expect(suggest([sown(2025, WHEAT)])).toEqual([
      'ALFALFA FIXES_NITROGEN',
      'FABA FIXES_NITROGEN',
      'LENTIL FIXES_NITROGEN',
    ]);
    const seasons = [sown(2025, WHEAT), sown(2024, ALFALFA)];
    expect(suggest(seasons)[2]).toBe('ALFALFA FIXES_NITROGEN');
  });

  it('gives the nitrogen of a legume to a cereal', () => {
    expect(suggest([sown(2025, FABA), sown(2024, WHEAT)])).toEqual([
      'BARLEY USES_NITROGEN',
      'WHEAT USES_NITROGEN',
      'TOMATO OTHER_FAMILY',
    ]);
  });

  it('keeps to the crops that grow with the rain on a dry parcel', () => {
    expect(suggest([sown(2025, WHEAT)], true)).toEqual([
      'FABA FIXES_NITROGEN',
      'LENTIL FIXES_NITROGEN',
    ]);
  });

  it('has nothing to say without history', () => {
    expect(suggest([])).toEqual([]);
  });
});
