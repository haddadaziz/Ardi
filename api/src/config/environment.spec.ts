import { validateEnvironment } from './environment.js';

const DATABASE_URL = 'postgresql://ardi:secret@localhost:5433/ardi';
const JWT_ACCESS_SECRET = 'a'.repeat(32);
const valid = { DATABASE_URL, JWT_ACCESS_SECRET };

describe('validateEnvironment', () => {
  it('applies defaults and converts the port to a number', () => {
    expect(validateEnvironment(valid)).toMatchObject({
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
      SITE_URL: 'http://localhost:3000',
      SMTP_URL: 'smtp://localhost:1025',
      OPEN_METEO_URL: 'https://api.open-meteo.com',
      OPEN_METEO_API_KEY: '',
      LOG_FORMAT: 'text',
      API_DOCS: 'on',
    });
    expect(validateEnvironment({ ...valid, API_PORT: '4000' })).toMatchObject({
      API_PORT: 4000,
    });
  });

  it('hides the documentation in production, unless it is asked for', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const online = {
      ...valid,
      SITE_URL: 'https://ardi.ma',
      SMTP_URL: 'smtps://user:secret@smtp.ardi.ma:465',
    };
    expect(validateEnvironment(online).API_DOCS).toBe('off');
    expect(validateEnvironment({ ...online, API_DOCS: 'on' }).API_DOCS).toBe(
      'on',
    );
    vi.unstubAllEnvs();
  });

  it('asks for the e-mail server and the address of the site in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => validateEnvironment(valid)).toThrow(/SITE_URL.*SMTP_URL/);
    vi.unstubAllEnvs();
  });

  it('reads an empty value as the default one', () => {
    expect(
      validateEnvironment({ ...valid, SITE_URL: '', SMTP_URL: '' }),
    ).toMatchObject({
      SITE_URL: 'http://localhost:3000',
      SMTP_URL: 'smtp://localhost:1025',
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
    [
      'wrong weather server',
      { ...valid, OPEN_METEO_URL: 'open-meteo' },
      /OPEN_METEO_URL/,
    ],
    ['wrong e-mail server', { ...valid, SMTP_URL: 'ardi' }, /SMTP_URL/],
    ['wrong log format', { ...valid, LOG_FORMAT: 'xml' }, /LOG_FORMAT/],
    ['wrong docs setting', { ...valid, API_DOCS: 'true' }, /API_DOCS/],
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
