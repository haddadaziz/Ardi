import { validateEnvironment } from './environment.js';

const DATABASE_URL = 'postgresql://ardi:secret@localhost:5433/ardi';

describe('validateEnvironment', () => {
  it('applies defaults and converts the port to a number', () => {
    expect(validateEnvironment({ DATABASE_URL })).toMatchObject({
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
    });
    expect(
      validateEnvironment({ DATABASE_URL, API_PORT: '4000' }),
    ).toMatchObject({ API_PORT: 4000 });
  });

  it.each([
    ['missing database', {}, /DATABASE_URL/],
    ['wrong database', { DATABASE_URL: 'mysql://localhost' }, /DATABASE_URL/],
    ['wrong port', { DATABASE_URL, API_PORT: 'abc' }, /API_PORT/],
    ['wrong origin', { DATABASE_URL, WEB_ORIGIN: 'ardi' }, /WEB_ORIGIN/],
  ])('refuses a %s', (_, environment, reason) => {
    expect(() => validateEnvironment(environment)).toThrow(reason);
  });
});
