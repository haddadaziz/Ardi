import { summarizeHealth } from './health-rules.js';

describe('State of a parcel', () => {
  it('is good while nothing is reported', () => {
    expect(summarizeHealth([])).toEqual({ level: 'GOOD', issues: [] });
  });

  it('follows its gravest issue', () => {
    const aphids = { name: 'Pucerons', severity: 'MEDIUM' } as const;
    const mildew = { name: 'Mildiou', severity: 'HIGH' } as const;
    expect(summarizeHealth([aphids]).level).toBe('WATCH');
    expect(summarizeHealth([mildew, aphids])).toEqual({
      level: 'POOR',
      issues: ['Mildiou', 'Pucerons'],
    });
  });
});
