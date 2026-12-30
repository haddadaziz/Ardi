import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import type { Position } from '../src/common/geo/polygon.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { today, toDay } from '../src/parcels/season.js';
import {
  type Forecast,
  OpenMeteoClient,
  placeKey,
} from '../src/weather/open-meteo.client.js';
import type { WeatherDto } from '../src/weather/weather.dto.js';

const squareAt = (x: number, y: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [x, y],
      [x + 0.002, y],
      [x + 0.002, y + 0.002],
      [x, y + 0.002],
      [x, y],
    ],
  ],
});

/** "2026-12-30", some days from today. */
const dayIn = (days: number) =>
  toDay(new Date(Date.parse(today()) + days * 86_400_000));

/** Yesterday is left over from an older reading. Hot, then a storm: every place has the same days. */
const FORECAST: Forecast = {
  readAt: new Date(),
  current: {
    weatherCode: 0,
    isDay: true,
    temperature: 30,
    humidity: 20,
    wind: 9,
  },
  days: [
    {
      date: dayIn(-1),
      weatherCode: 0,
      min: 15,
      max: 50,
      rain: 0,
      rainChance: 0,
      gusts: 30,
    },
    {
      date: dayIn(0),
      weatherCode: 0,
      min: 15,
      max: 39,
      rain: 0,
      rainChance: 0,
      gusts: 30,
    },
    {
      date: dayIn(1),
      weatherCode: 1,
      min: 14,
      max: 25,
      rain: 0,
      rainChance: 0,
      gusts: 30,
    },
    {
      date: dayIn(2),
      weatherCode: 63,
      min: 12,
      max: 20,
      rain: 25,
      rainChance: 90,
      gusts: 30,
    },
  ],
};

describe('Weather', () => {
  let app: INestApplication<App>;
  let counter = 0;
  const read = vi.fn((positions: Position[]) =>
    Promise.resolve(new Map(positions.map((at) => [placeKey(at), FORECAST]))),
  );

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(
        new PrismaService(
          new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
        ),
      )
      .overrideProvider(OpenMeteoClient)
      .useValue({ read })
      .compile();
    app = module.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (
    method: 'get' | 'post',
    path: string,
    { accessToken }: SessionDto,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);

  async function createManager(): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Salma Idrissi',
        email: `weather${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role: 'MANAGER',
      })
      .expect(201);
    return body as SessionDto;
  }

  async function createFarm(): Promise<SessionDto> {
    const manager = await createManager();
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    }).expect(201);
    return manager;
  }

  it('needs a login and a farm', async () => {
    await request(app.getHttpServer()).get('/api/weather').expect(401);
    await call('get', 'weather', await createManager()).expect(403);
  });

  it('has nothing to say, and asks nobody, before the first place', async () => {
    read.mockClear();
    const { body } = await call('get', 'weather', await createFarm()).expect(
      200,
    );
    expect(body).toEqual({
      forecasts: [],
      farm: null,
      parcels: [],
      buildings: [],
    });
    expect(read).not.toHaveBeenCalled();
  });

  it('gives each place its forecast, its alerts and the works to move', async () => {
    const manager = await createFarm();
    const createParcel = async (values: object) => {
      const { body } = await call('post', 'parcels', manager, {
        soilType: 'HAMRI',
        irrigationSystem: 'DRIP',
        polygon: squareAt(-9.23, 32.3),
        ...values,
      }).expect(201);
      return body.id as string;
    };
    const tomatoes = await createParcel({
      name: 'Bir A',
      crop: { code: 'TOMATO', sowingDate: dayIn(-20) },
    });
    const bare = await createParcel({
      name: 'Bir B',
      polygon: squareAt(-9.4, 32.3),
    });
    const archived = await createParcel({ name: 'Bir C' });
    await call('post', `parcels/${archived}/archive`, manager).expect(200);
    const plan = {
      type: 'IRRIGATION',
      parcelId: tomatoes,
      assignedToId: manager.user.id,
      inputs: [],
    };
    const { body: early } = await call('post', 'tasks', manager, {
      ...plan,
      title: 'Tour d’eau',
      scheduledDate: dayIn(1),
    }).expect(201);
    await call('post', 'tasks', manager, {
      ...plan,
      title: 'Plus tard',
      scheduledDate: dayIn(6),
    }).expect(201);
    const { body: house } = await call('post', 'buildings', manager, {
      name: 'Poulailler',
      type: 'POULTRY_HOUSE',
      longitude: -9.23,
      latitude: 32.3,
      capacity: 100,
    }).expect(201);
    const readBuilding = async () => {
      const { body } = await call('get', 'weather', manager).expect(200);
      return (body as WeatherDto).buildings[0];
    };
    expect(await readBuilding()).toMatchObject({ id: house.id, alerts: [] });
    await call('post', 'herds', manager, {
      name: 'Pondeuses',
      species: 'POULTRY',
      tracking: 'BATCH',
      buildingId: house.id,
      entry: { type: 'PURCHASE', quantity: 50, date: dayIn(-20) },
    }).expect(201);
    expect(await readBuilding()).toMatchObject({
      alerts: [{ type: 'HEATWAVE', severity: 'HIGH' }],
    });

    const { body } = await call('get', 'weather', manager).expect(200);
    const weather = body as WeatherDto;
    expect(weather.forecasts).toHaveLength(2);
    expect(weather.farm).toBe(0);
    expect(weather.forecasts[0].days[0].date).toBe(dayIn(0));
    expect(weather.parcels.map(({ id }) => id)).toEqual([tomatoes, bare]);
    expect(weather.parcels[1]).toMatchObject({ forecast: 1, alerts: [] });
    expect(weather.parcels[0].alerts).toMatchObject([
      { type: 'HEATWAVE', stage: 'GROWING', value: 39 },
      {
        type: 'RAIN',
        value: 25,
        tasks: [{ id: early.id, title: 'Tour d’eau', scheduledDate: dayIn(1) }],
      },
    ]);

    // Another farm sees none of it.
    const { body: other } = await call('get', 'weather', await createFarm());
    expect((other as WeatherDto).parcels).toEqual([]);
  });
});
