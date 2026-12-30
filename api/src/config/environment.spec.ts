import { validateEnvironment } from './environment.js';

const DATABASE_URL = 'postgresql://ardi:secret@localhost:5433/ardi';
const JWT_ACCESS_SECRET = 'a'.repeat(32);
const valid = { DATABASE_URL, JWT_ACCESS_SECRET };

describe('validateEnvironment', () => {
  it('applies defaults and converts the port to a number', () => {
    expect(validateEnvironment(valid)).toMatchObject({
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
    });
    expect(validateEnvironment({ ...valid, API_PORT: '4000' })).toMatchObject({
      API_PORT: 4000,
    });
  });

  it.each([
    ['missing database', { JWT_ACCESS_SECRET }, /DATABASE_URL/],
    [
      'wrong database',
      { ...valid, DATABASE_URL: 'mysql://localhost' },
      /DATABASE_URL/,
    ],
    ['wrong port', { ...valid, API_PORT: 'abc' }, /API_PORT/],
    ['wrong origin', { ...valid, WEB_ORIGIN: 'ardi' }, /WEB_ORIGIN/],
    ['missing secret', { DATABASE_URL }, /JWT_ACCESS_SECRET/],
    [
      'short secret',
      { ...valid, JWT_ACCESS_SECRET: 'abc' },
      /JWT_ACCESS_SECRET/,
    ],
  ])('refuses a %s', (_, environment, reason) => {
    expect(() => validateEnvironment(environment)).toThrow(reason);
  });
});
