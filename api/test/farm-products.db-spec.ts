import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { ProfitabilityDto } from '../src/analytics/profitability.dto.js';
import { today, toDay } from '../src/parcels/season.js';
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

/** What the farm grows feeds its herds, and what they leave feeds its parcels. */
describe('Farm products', () => {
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
        email: `product-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  /** A parcel of barley that cost 500 DH and gave 1000 kg, and two cows. */
  async function createFarm() {
    const manager = await register('MANAGER');
    const add = async (path: string, values: object) => {
      const { body, status } = await call('post', path, manager, values);
      expect([path, status, body]).toEqual([path, 201, body]);
      return body as Record<string, any>;
    };
    await add('farms', {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    });
    const technician = await register('TECHNICIAN');
    await verifyEmail(app, technician);
    const invitation = await add('invitations', {
      email: technician.user.email,
    });
    await call(
      'post',
      `invitations/${invitation.id}/accept`,
      technician,
    ).expect(204);
    const parcel = await add('parcels', {
      name: 'Bir Nord',
      polygon: POLYGON,
      soilType: 'HAMRI',
      irrigationSystem: 'DRIP',
      crop: { code: 'BARLEY', sowingDate: dayIn(-120) },
    });
    await add('tasks/done', {
      title: 'Désherbage',
      type: 'WEEDING',
      parcelId: parcel.id,
      assignedToId: technician.user.id,
      completedOn: dayIn(-60),
      inputs: [],
      labor: { quantity: 5, unit: 'DAY', unitCost: 100 },
    });
    const lot = await add(`parcels/${parcel.id}/harvests`, {
      harvestDate: dayIn(-5),
      quantityKg: 1000,
      qualityGrade: 'B',
      estimatedPricePerKg: 3,
    });
    const herd = await add('herds', {
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    await add(`herds/${herd.id}/animals`, {
      tagNumber: `MA ${counter}`,
      sex: 'FEMALE',
      entryType: 'INITIAL',
      entryDate: dayIn(-200),
    });
    return {
      manager,
      technician,
      parcelId: parcel.id as string,
      lotId: lot.id as string,
      herdId: herd.id as string,
      add,
    };
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  let farm: Farm;

  beforeEach(async () => {
    farm = await createFarm();
  });

  const stock = (values: object, person = farm.manager) =>
    call('post', `harvests/${farm.lotId}/stock`, person, {
      date: dayIn(-2),
      ...values,
    });
  const collect = (values: object, person = farm.manager) =>
    call('post', `herds/${farm.herdId}/manure`, person, {
      date: dayIn(-2),
      ...values,
    });
  const readMargins = async () =>
    (await call('get', 'analytics/profitability', farm.manager).expect(200))
      .body as ProfitabilityDto;
  const addItem = (values: object) =>
    farm.add('stock/items', {
      name: 'Orge',
      category: 'FEED',
      unit: 'KG',
      lowStockThreshold: 0,
      ...values,
    });

  it('puts a part of a lot in stock at its cost, and the rest stays to sell', async () => {
    const { body: before } = await call(
      'get',
      `harvests/${farm.lotId}`,
      farm.manager,
    ).expect(200);
    expect(before).toMatchObject({ costPerKg: 0.5, stockedKg: 0, value: 3000 });

    const { body: lot } = await stock({
      newItemName: 'Orge de la ferme',
      quantityKg: 800,
    }).expect(201);
    expect(lot).toMatchObject({
      stockedKg: 800,
      // 800 kg at 0.50, and 200 kg at 3.
      value: 1000,
      stockEntries: [
        {
          date: dayIn(-2),
          quantityKg: 800,
          value: 400,
          itemName: 'Orge de la ferme',
          itemQuantity: 800,
          unit: 'KG',
        },
      ],
    });
    const { body: item } = await call(
      'get',
      `stock/items/${lot.stockEntries[0].itemId}`,
      farm.manager,
    ).expect(200);
    expect(item).toMatchObject({
      category: 'FEED',
      quantity: 800,
      unitCost: 0.5,
      movements: [
        {
          type: 'IN',
          reason: 'HARVEST',
          totalCost: 400,
          harvestLot: { id: farm.lotId, lotCode: lot.lotCode },
          herd: null,
        },
      ],
    });
  });

  it('counts nothing twice once the herd has eaten it', async () => {
    const { body: lot } = await stock({
      newItemName: 'Orge de la ferme',
      quantityKg: 1000,
    }).expect(201);
    const stocked = await readMargins();
    expect(stocked.total).toMatchObject({
      revenue: 500,
      estimatedRevenue: 0,
      stockedRevenue: 500,
      margin: 0,
      unpricedLots: 0,
    });

    await farm.add('tasks/done', {
      title: 'Orge aux vaches',
      type: 'FEEDING',
      herdId: farm.herdId,
      assignedToId: farm.technician.user.id,
      completedOn: dayIn(0),
      inputs: [{ itemId: lot.stockEntries[0].itemId, quantity: 400 }],
    });
    const { total, livestock } = await readMargins();
    expect(total.margin).toBe(0);
    expect(livestock).toMatchObject({ feedCost: 200, margin: -200 });
  });

  it('asks for the number of bags, and takes the value of the manager', async () => {
    const bags = await addItem({ unit: 'BAG' });
    const { body: refused } = await stock({
      itemId: bags.id,
      quantityKg: 100,
    }).expect(400);
    expect(refused.fields[0].field).toBe('itemQuantity');
    await stock({
      itemId: bags.id,
      quantityKg: 100,
      itemQuantity: 4,
      costPerKg: 2,
    }).expect(201);
    const { body: item } = await call(
      'get',
      `stock/items/${bags.id}`,
      farm.manager,
    ).expect(200);
    expect(item).toMatchObject({ quantity: 4, unitCost: 50, value: 200 });
  });

  it('refuses more than the lot, a day before the harvest and another category', async () => {
    const feed = await addItem({});
    const urea = await addItem({ name: 'Urée', category: 'FERTILIZER' });
    const codeOf = async (values: object, status: number) =>
      (await stock(values).expect(status)).body.code as string;
    const all = { itemId: feed.id, quantityKg: 600 };
    expect(await codeOf({ ...all, quantityKg: 1001 }, 409)).toBe(
      'NOT_ENOUGH_HARVEST',
    );
    expect(await codeOf({ ...all, date: dayIn(-6) }, 400)).toBe(
      'VALIDATION_ERROR',
    );
    expect(await codeOf({ quantityKg: 600 }, 400)).toBe('VALIDATION_ERROR');
    expect(await codeOf({ ...all, newItemName: 'Orge 2' }, 400)).toBe(
      'VALIDATION_ERROR',
    );
    expect(await codeOf({ quantityKg: 1, newItemName: 'Orge' }, 409)).toBe(
      'ITEM_NAME_TAKEN',
    );
    expect(await codeOf({ ...all, itemId: urea.id }, 409)).toBe(
      'ITEM_NOT_SUITABLE',
    );
    // Two people at once: only one takes the 600 kg.
    const answers = await Promise.all([stock(all), stock(all)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([201, 409]);
  });

  it('protects a lot in stock until its entry is undone', async () => {
    const { body: lot } = await stock({
      newItemName: 'Orge de la ferme',
      quantityKg: 800,
    }).expect(201);
    const path = `harvests/${farm.lotId}`;
    const values = {
      harvestDate: dayIn(-5),
      quantityKg: 800,
      qualityGrade: 'B',
    };
    await call('put', path, farm.manager, values).expect(200);
    for (const wrong of [
      { ...values, quantityKg: 799 },
      { ...values, harvestDate: dayIn(-1) },
    ]) {
      const { body } = await call('put', path, farm.manager, wrong).expect(409);
      expect(body.code).toBe('LOT_IN_STOCK');
    }
    await call('delete', path, farm.manager).expect(409);
    const [{ id, itemId }] = lot.stockEntries;
    await call(
      'delete',
      `stock/items/${itemId}/movements/${id}`,
      farm.manager,
    ).expect(200);
    await call('delete', path, farm.manager).expect(204);
  });

  it('lets a technician do it without any price', async () => {
    const feed = await addItem({});
    const values = { itemId: feed.id, quantityKg: 100 };
    await stock({ ...values, costPerKg: 2 }, farm.technician).expect(403);
    await stock(
      { quantityKg: 100, newItemName: 'Orge 2' },
      farm.technician,
    ).expect(403);
    const { body: lot } = await stock(values, farm.technician).expect(201);
    expect(lot).toMatchObject({
      stockedKg: 100,
      value: null,
      costPerKg: null,
      stockEntries: [{ quantityKg: 100, value: null }],
    });
    // It still came in at its cost.
    const { body: item } = await call(
      'get',
      `stock/items/${feed.id}`,
      farm.manager,
    );
    expect(item.unitCost).toBe(0.5);

    const manure = await addItem({ name: 'Fumier', category: 'FERTILIZER' });
    const heap = { itemId: manure.id, quantity: 500 };
    await collect({ ...heap, unitCost: 1 }, farm.technician).expect(403);
    const { body: collected } = await collect(heap, farm.technician).expect(
      201,
    );
    expect(collected).toMatchObject({ quantity: 500, value: null });
  });

  it('follows the manure from the herd to the parcel', async () => {
    // Worth nothing by default: it changes no margin.
    const { body: item } = await collect({
      newItemName: 'Fumier',
      quantity: 1000,
    }).expect(201);
    expect(item).toMatchObject({
      name: 'Fumier',
      category: 'FERTILIZER',
      value: 0,
      movements: [
        { reason: 'MANURE', herd: { id: farm.herdId, name: 'Laitières' } },
      ],
    });
    expect((await readMargins()).herds).toEqual([]);

    await collect({ itemId: item.id, quantity: 1000, unitCost: 0.4 }).expect(
      201,
    );
    await farm.add('tasks/done', {
      title: 'Épandage du fumier',
      type: 'FERTILIZATION',
      parcelId: farm.parcelId,
      assignedToId: farm.technician.user.id,
      completedOn: dayIn(0),
      inputs: [{ itemId: item.id, quantity: 2000 }],
    });
    const { total, livestock } = await readMargins();
    expect(livestock).toMatchObject({
      revenue: 400,
      stockedRevenue: 400,
      margin: 400,
    });
    expect(total.inputCost).toBe(400);

    const feed = await addItem({});
    const { body } = await collect({ itemId: feed.id, quantity: 1 }).expect(
      409,
    );
    expect(body.code).toBe('ITEM_NOT_SUITABLE');
    const { body: kept } = await call(
      'delete',
      `herds/${farm.herdId}`,
      farm.manager,
    ).expect(409);
    expect(kept.code).toBe('HERD_HAS_RECORDS');
  });
});
