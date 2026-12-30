import { KNOWN_PASSWORD, readPassword } from './settings.js';

const HOME = 'postgresql://ardi:secret@localhost:5433/ardi';
const AWAY = 'postgresql://ardi:secret@db.example.com:5432/ardi';
const OWN = 'choisi-pour-ce-serveur';

describe('readPassword', () => {
  it('gives the known password on a development computer only', () => {
    expect(readPassword({ DATABASE_URL: HOME })).toBe(KNOWN_PASSWORD);
    expect(
      readPassword({ DATABASE_URL: HOME.replace('localhost:5433', 'db:5432') }),
    ).toBe(KNOWN_PASSWORD);
    for (const settings of [
      { DATABASE_URL: AWAY },
      { DATABASE_URL: AWAY, DEMO_PASSWORD: KNOWN_PASSWORD },
      { DATABASE_URL: HOME, NODE_ENV: 'production' },
    ]) {
      expect(() => readPassword(settings)).toThrow('DEMO_PASSWORD');
    }
  });

  it('takes a password chosen for the occasion, unless it is too short', () => {
    expect(readPassword({ DATABASE_URL: AWAY, DEMO_PASSWORD: OWN })).toBe(OWN);
    expect(readPassword({ DATABASE_URL: HOME, DEMO_PASSWORD: OWN })).toBe(OWN);
    expect(() =>
      readPassword({ DATABASE_URL: HOME, DEMO_PASSWORD: 'court' }),
    ).toThrow('12');
  });
});
