import { type CropStage, frostLimit, stageOn } from './crop-stages.js';

const wheat = { code: 'SOFT_WHEAT', sowingDate: '2026-11-15' };
const almond = { code: 'ALMOND', sowingDate: '2015-02-01' };
const citrus = { code: 'CITRUS', sowingDate: '2015-02-01' };

describe('Stage of a crop', () => {
  it.each<[string, typeof wheat, string, CropStage | null]>([
    ['not sown yet', wheat, '2026-11-14', null],
    ['just sown', wheat, '2026-11-15', 'GROWING'],
    ['in flower', wheat, '2027-03-20', 'FLOWERING'],
    ['ripe', wheat, '2027-05-20', 'RIPENING'],
    ['a sleeping orchard', almond, '2027-01-10', 'DORMANT'],
    ['an orchard in flower', almond, '2027-02-10', 'FLOWERING'],
    ['a harvest across the new year', citrus, '2027-01-10', 'RIPENING'],
    [
      'a crop without flowers to protect',
      { ...wheat, code: 'ONION' },
      '2027-05-20',
      'GROWING',
    ],
    [
      'a crop without its nature',
      { ...wheat, code: 'QUINOA' },
      '2027-05-20',
      'GROWING',
    ],
  ])('tells %s', (_, crop, day, stage) => {
    expect(stageOn(crop, day)).toBe(stage);
  });

  it('fears the frost most in flower, and never while a tree sleeps', () => {
    expect(frostLimit(wheat, 'GROWING')).toBe(-9);
    expect(frostLimit(wheat, 'FLOWERING')).toBe(-1);
    expect(frostLimit(almond, 'DORMANT')).toBeNull();
  });
});
