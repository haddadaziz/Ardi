import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { ProfitabilityDto } from '../src/analytics/profitability.dto.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { seasonOf, today, toDay } from '../src/parcels/season.js';
import { verifyEmail } from './database/verify-email.js';

const POLYGON = {
  type: 'Polygon',
  coordinates: [
    [
      [-9.23, 32.3],
      [-9.227, 32.3],
      [-9.227, 32.303],
      [-9.23, 32.303],
      [-9.23, 32.3],
    ],
  ],
};

/** "2026-12-30", some days from today. */
const dayIn = (days: number) =>
  toDay(new Date(Date.parse(today()) + days * 86_400_000));

const NO_LIVESTOCK = {
  revenue: 0,
  estimatedRevenue: 0,
  stockedRevenue: 0,
  purchaseCost: 0,
  feedCost: 0,
  careCost: 0,
  laborCost: 0,
  margin: 0,
  unpricedLots: 0,
  unpricedMovements: 0,
};

describe('Profitability', () => {
  let app: INestApplication<App>;
  let counter = 0;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(
        new PrismaService(
          new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
        ),
      )
      .compile();
    app = module.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    { accessToken }: SessionDto,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);

  async function register(role: 'MANAGER' | 'TECHNICIAN'): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: role === 'MANAGER' ? 'Salma Idrissi' : 'Youssef Amrani',
        email: `profit-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  /** A farm with a technician, a parcel of tomatoes and a fungicide in stock. */
  async function createFarm() {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    }).expect(201);
    const technician = await register('TECHNICIAN');
    await verifyEmail(app, technician);
    const invitation = await call('post', 'invitations', manager, {
      email: technician.user.email,
    }).expect(201);
    await call(
      'post',
      `invitations/${invitation.body.id}/accept`,
      technician,
    ).expect(204);
    const parcel = await call('post', 'parcels', manager, {
      name: 'Bir Nord',
      polygon: POLYGON,
      soilType: 'HAMRI',
      irrigationSystem: 'DRIP',
      crop: { code: 'TOMATO', sowingDate: dayIn(-120) },
    }).expect(201);
    const fungicide = await call('post', 'stock/items', manager, {
      name: 'Fongicide',
      category: 'PHYTO',
      unit: 'LITER',
      lowStockThreshold: 0,
      entry: { quantity: 100, unitCost: 80, date: dayIn(-60) },
    }).expect(201);
    return {
      manager,
      technician,
      parcelId: parcel.body.id as string,
      fungicideId: fungicide.body.id as string,
    };
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  let farm: Farm;

  beforeEach(async () => {
    farm = await createFarm();
  });

  const read = async (season = ''): Promise<ProfitabilityDto> => {
    const { body } = await call(
      'get',
      `analytics/profitability${season && `?season=${season}`}`,
      farm.manager,
    ).expect(200);
    return body as ProfitabilityDto;
  };

  async function record(values: object): Promise<string> {
    const { body } = await call('post', 'tasks/done', farm.manager, {
      title: 'Travail',
      type: 'OTHER',
      parcelId: farm.parcelId,
      assignedToId: farm.technician.user.id,
      completedOn: dayIn(0),
      inputs: [],
      ...values,
    }).expect(201);
    return body.id as string;
  }

  const treat = () =>
    record({
      type: 'PHYTO_TREATMENT',
      darDays: 0,
      inputs: [{ itemId: farm.fungicideId, quantity: 2.5 }],
      labor: { quantity: 1.5, unit: 'DAY', unitCost: 100 },
    });

  const declare = (values: object) =>
    call('post', `parcels/${farm.parcelId}/harvests`, farm.manager, {
      harvestDate: dayIn(0),
      quantityKg: 100,
      qualityGrade: 'A',
      ...values,
    }).expect(201);

  it('adds up the inputs, the labour, the water and the lots', async () => {
    await treat();
    await record({ type: 'IRRIGATION', waterVolumeM3: 40.5 });
    await declare({ estimatedPricePerKg: 3, actualPricePerKg: 4.2 });
    await declare({ quantityKg: 50, estimatedPricePerKg: 3 });
    await declare({ quantityKg: 25 });
    // Only planned: it costs nothing yet.
    await call('post', 'tasks', farm.manager, {
      title: 'Désherbage',
      type: 'WEEDING',
      parcelId: farm.parcelId,
      assignedToId: farm.technician.user.id,
      scheduledDate: dayIn(0),
      inputs: [],
      labor: { quantity: 3, unit: 'DAY', unitCost: 100 },
    }).expect(201);

    const totals = {
      revenue: 570,
      estimatedRevenue: 150,
      stockedRevenue: 0,
      inputCost: 200,
      laborCost: 150,
      margin: 220,
      harvestedKg: 175,
      costPerKg: 2,
      waterM3: 40.5,
      unpricedLots: 1,
    };
    const season = seasonOf(today());
    expect(await read()).toEqual({
      season,
      seasons: [season],
      total: totals,
      parcels: [{ ...totals, parcelId: farm.parcelId, cropCodes: ['TOMATO'] }],
      crops: [{ ...totals, cropCode: 'TOMATO', parcelIds: [farm.parcelId] }],
      livestock: NO_LIVESTOCK,
      herds: [],
      unpricedWorks: [],
      otherCosts: { losses: 0, unassigned: 0 },
    });
  });

  it('keeps the price of the day of the work, and counts a reopened one once', async () => {
    const id = await treat();
    await call(
      'post',
      `stock/items/${farm.fungicideId}/movements`,
      farm.manager,
      {
        reason: 'PURCHASE',
        date: dayIn(0),
        quantity: 97.5,
        unitCost: 120,
      },
    ).expect(201);
    expect((await read()).total.inputCost).toBe(200);
    await call('post', `tasks/${id}/reopen`, farm.manager).expect(200);
    expect((await read()).total).toMatchObject({ inputCost: 0, laborCost: 0 });
    await call('post', `tasks/${id}/complete`, farm.manager, {
      completedOn: dayIn(0),
      darDays: 0,
      inputs: [{ itemId: farm.fungicideId, quantity: 1 }],
    }).expect(200);
    const { inputCost } = (await read()).total;
    expect(inputCost).toBeGreaterThan(80);
    expect(inputCost).toBeLessThan(120);
  });

  it('shows apart what belongs to no parcel', async () => {
    const herd = await call('post', 'herds', farm.manager, {
      name: 'Pondeuses',
      species: 'POULTRY',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: dayIn(-10), quantity: 50 },
    }).expect(201);
    await record({
      type: 'CLEANING',
      parcelId: null,
      herdId: herd.body.id ?? herd.body.herd.id,
      labor: { quantity: 4, unit: 'HOUR', unitCost: 15 },
    });
    const move = (values: object) =>
      call('post', `stock/items/${farm.fungicideId}/movements`, farm.manager, {
        date: dayIn(0),
        ...values,
      }).expect(201);
    await move({ reason: 'LOSS', quantity: 2 });
    await move({ reason: 'USE', quantity: 1 });
    await move({ reason: 'COUNT', quantity: 96 });
    expect(await read()).toMatchObject({
      total: { margin: 0 },
      parcels: [],
      crops: [],
      livestock: { laborCost: 60, margin: -60, unpricedMovements: 1 },
      otherCosts: { losses: 240, unassigned: 80 },
    });
  });

  it('tells which works have labor without a price', async () => {
    const { body: work } = await call('post', 'tasks/done', farm.technician, {
      type: 'WEEDING',
      title: 'Désherbage',
      parcelId: farm.parcelId,
      assignedToId: farm.technician.user.id,
      completedOn: dayIn(-1),
      inputs: [],
      labor: { quantity: 2, unit: 'DAY' },
    }).expect(201);
    expect((await read()).unpricedWorks).toEqual([
      { taskId: work.id, title: 'Désherbage', date: dayIn(-1) },
    ]);
    await call('patch', `tasks/${work.id}/labor-price`, farm.manager, {
      unitCost: 90,
    }).expect(200);
    expect(await read()).toMatchObject({
      unpricedWorks: [],
      total: { laborCost: 180 },
    });
  });

  it('gives the margin of each herd, and the cost of what it produces', async () => {
    const createHerd = async (values: object): Promise<string> => {
      const { body } = await call('post', 'herds', farm.manager, values).expect(
        201,
      );
      return body.id as string;
    };
    const hens = await createHerd({
      name: 'Pondeuses',
      species: 'POULTRY',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: dayIn(0), quantity: 50, amount: 100 },
    });
    const cows = await createHerd({
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    const { body: added } = await call(
      'post',
      `herds/${cows}/animals`,
      farm.manager,
      {
        tagNumber: 'MA 1',
        sex: 'FEMALE',
        entryType: 'PURCHASE',
        entryDate: dayIn(0),
        amount: 15000,
      },
    ).expect(201);
    const { body: feed } = await call('post', 'stock/items', farm.manager, {
      name: 'Aliment',
      category: 'FEED',
      unit: 'KG',
      lowStockThreshold: 0,
      entry: { quantity: 100, unitCost: 4, date: dayIn(-60) },
    }).expect(201);
    await record({
      type: 'FEEDING',
      parcelId: null,
      herdId: hens,
      inputs: [{ itemId: feed.id, quantity: 10 }],
      durationDays: 1,
    });
    await record({
      type: 'CLEANING',
      parcelId: null,
      herdId: cows,
      labor: { quantity: 1, unit: 'DAY', unitCost: 100 },
    });
    const save = (herdId: string, path: string, values: object) =>
      call(
        path === 'lots' ? 'post' : 'put',
        `herds/${herdId}/${path}`,
        farm.manager,
        values,
      );
    const production = `productions/${dayIn(0)}`;
    await save(hens, production, { quantity: 45, brokenEggs: 5 }).expect(200);
    await save(cows, production, { quantity: 40, animalCount: 1 }).expect(200);
    const lot = {
      firstDay: dayIn(0),
      lastDay: dayIn(0),
      qualityGrade: 'A',
    };
    await save(hens, 'lots', {
      ...lot,
      quantity: 30,
      actualPricePerUnit: 1.125,
    }).expect(201);
    await save(hens, 'lots', {
      ...lot,
      quantity: 10,
      estimatedPricePerUnit: 1,
    }).expect(201);
    await save(cows, 'lots', { ...lot, quantity: 40 }).expect(201);
    await call('post', `herds/${cows}/movements`, farm.manager, {
      type: 'SALE',
      date: dayIn(0),
      animalIds: [added.animals[0].id],
      amount: 16000,
    }).expect(201);

    const { herds, livestock, total, seasons } = await read();
    expect(herds).toEqual([
      {
        ...NO_LIVESTOCK,
        herdId: cows,
        revenue: 16000,
        purchaseCost: 15000,
        laborCost: 100,
        margin: 900,
        unpricedLots: 1,
        product: 'MILK',
        quantity: 40,
        costPerUnit: 2.5,
      },
      {
        ...NO_LIVESTOCK,
        herdId: hens,
        revenue: 43.75,
        estimatedRevenue: 10,
        purchaseCost: 100,
        feedCost: 40,
        margin: -96.25,
        product: 'EGG',
        quantity: 40,
        costPerUnit: 3.5,
      },
    ]);
    expect(livestock).toMatchObject({ margin: 803.75, unpricedLots: 1 });
    expect(total.margin).toBe(0);
    expect(seasons).toEqual([seasonOf(today())]);
    expect((await read('2001-2002')).herds).toEqual([]);
  });

  it('is read by the manager only, one farm at a time', async () => {
    await treat();
    const path = 'analytics/profitability';
    const { body } = await call('get', path, farm.technician).expect(403);
    expect(body.code).toBe('ROLE_NOT_ALLOWED');
    const other = await createFarm();
    const { body: empty } = await call('get', path, other.manager).expect(200);
    expect(empty).toMatchObject({ parcels: [], total: { inputCost: 0 } });
    expect((await read('2001-2002')).parcels).toEqual([]);
    await call('get', `${path}?season=2026`, farm.manager).expect(400);
  });
});
