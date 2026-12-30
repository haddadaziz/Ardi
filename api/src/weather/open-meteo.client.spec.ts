import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Position } from '../common/geo/polygon.js';
import { OpenMeteoClient, placeKey } from './open-meteo.client.js';

const SAFI: Position = [-9.2284, 32.3015];
const NEXT_FIELD: Position = [-9.2291, 32.3021];
const AGADIR: Position = [-9.5, 30.4];

const answer = (max: number) => ({
  current: {
    is_day: 1,
    temperature_2m: 18.4,
    relative_humidity_2m: 60,
    wind_speed_10m: 12,
    weather_code: 2,
  },
  daily: {
    time: ['2027-01-01'],
    weather_code: [61],
    temperature_2m_max: [max],
    temperature_2m_min: [8],
    precipitation_sum: [4.5],
    precipitation_probability_max: [null],
    wind_gusts_10m_max: [40],
  },
});

describe('OpenMeteoClient', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const respond = (body: unknown, status = 200) =>
    fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
  const createClient = (settings = {}) =>
    new OpenMeteoClient(
      new ConfigService({
        OPEN_METEO_URL: 'https://api.open-meteo.com',
        OPEN_METEO_API_KEY: '',
        ...settings,
      }),
    );
  const calledUrl = () => fetchMock.mock.lastCall![0] as URL;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('asks once for neighbours, with rounded coordinates', async () => {
    respond([answer(20), answer(25)]);
    const forecasts = await createClient().read([SAFI, NEXT_FIELD, AGADIR]);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(calledUrl().searchParams.get('latitude')).toBe('32.30,30.40');
    expect(calledUrl().searchParams.get('longitude')).toBe('-9.23,-9.50');
    expect(calledUrl().searchParams.has('apikey')).toBe(false);
    expect(forecasts.get(placeKey(AGADIR))?.days).toEqual([
      {
        date: '2027-01-01',
        weatherCode: 61,
        min: 8,
        max: 25,
        rain: 4.5,
        rainChance: 100,
        gusts: 40,
      },
    ]);
  });

  it('uses the paid server once it has a key', async () => {
    respond(answer(20));
    await createClient({
      OPEN_METEO_URL: 'https://customer-api.open-meteo.com',
      OPEN_METEO_API_KEY: 'abc',
    }).read([SAFI]);
    expect(calledUrl().host).toBe('customer-api.open-meteo.com');
    expect(calledUrl().searchParams.get('apikey')).toBe('abc');
  });

  it('keeps a forecast for an hour, and shares a call in progress', async () => {
    const client = createClient();
    respond(answer(20));
    await Promise.all([client.read([SAFI]), client.read([SAFI])]);
    vi.advanceTimersByTime(59 * 60_000);
    await client.read([SAFI]);
    expect(fetchMock).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(2 * 60_000);
    respond(answer(30));
    const forecasts = await client.read([SAFI]);
    expect(forecasts.get(placeKey(SAFI))?.days[0].max).toBe(30);
  });

  it('falls back on the last forecast for half a day, without insisting', async () => {
    const client = createClient();
    respond(answer(20));
    await client.read([SAFI]);
    vi.advanceTimersByTime(2 * 3_600_000);
    respond({ error: true }, 500);
    expect((await client.read([SAFI])).size).toBe(1);
    await client.read([SAFI]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(11 * 3_600_000);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(client.read([SAFI])).rejects.toMatchObject({ status: 503 });
  });

  it('leaves out a day that is not complete', async () => {
    const body = answer(20);
    const daily = Object.fromEntries(
      Object.entries(body.daily).map(([name, values]) => [
        name,
        [...values, name === 'time' ? '2027-01-02' : null],
      ]),
    );
    respond({ ...body, daily });
    const forecasts = await createClient().read([SAFI]);
    expect(forecasts.get(placeKey(SAFI))?.days).toHaveLength(1);
  });

  it('refuses an answer it does not understand', async () => {
    respond({ daily: {} });
    await expect(createClient().read([SAFI])).rejects.toMatchObject({
      status: 503,
    });
  });
});
