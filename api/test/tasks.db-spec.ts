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
import type { ParcelDto } from '../src/parcels/parcel.dto.js';
import type { StockItemDetailDto } from '../src/stock/stock.dto.js';
import { levelOf } from '../src/stock/stock-level.js';
import type { TaskDto } from '../src/tasks/task.dto.js';
import { verifyEmail } from './database/verify-email.js';

const NOBODY = '00000000-0000-4000-8000-000000000000';
const DAY = '2026-12-20';
const LABOR = { quantity: 2.5, unit: 'DAY', unitCost: 120 };
/** What a technician writes. */
const HOURS = { quantity: LABOR.quantity, unit: LABOR.unit };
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

describe('Tasks', () => {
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
        email: `task-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  async function createItem(manager: SessionDto, values: object) {
    const { body } = await call('post', 'stock/items', manager, {
      unit: 'KG',
      lowStockThreshold: 0,
      entry: { quantity: 100, unitCost: 4, date: '2026-12-01' },
      ...values,
    }).expect(201);
    return body as StockItemDetailDto;
  }

  /** A farm with a team, a parcel of wheat, a herd and three items in stock. */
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
      crop: { code: 'SOFT_WHEAT', sowingDate: '2026-11-15' },
    }).expect(201);
    const herd = await call('post', 'herds', manager, {
      name: 'Brebis',
      species: 'SHEEP',
      tracking: 'BATCH',
    }).expect(201);
    const urea = await createItem(manager, {
      name: 'Urée',
      category: 'FERTILIZER',
    });
    const fungicide = await createItem(manager, {
      name: 'Fongicide',
      category: 'PHYTO',
      unit: 'LITER',
    });
    const vaccine = await createItem(manager, {
      name: 'Vaccin',
      category: 'VETERINARY',
    });
    const plan = {
      title: 'Urée au tallage',
      type: 'FERTILIZATION',
      parcelId: parcel.body.id as string,
      assignedToId: technician.user.id,
      scheduledDate: '2026-12-28',
      inputs: [{ itemId: urea.id, quantity: 40 }],
    };
    return {
      manager,
      technician,
      parcel: parcel.body as ParcelDto,
      herdId: herd.body.id as string,
      urea,
      fungicide,
      vaccine,
      plan,
    };
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  let farm: Farm;

  beforeEach(async () => {
    farm = await createFarm();
  });

  async function create(values: object = {}, person = farm.manager) {
    const { body } = await call('post', 'tasks', person, {
      ...farm.plan,
      ...values,
    }).expect(201);
    return body as TaskDto;
  }

  const treatment = () => ({
    title: 'Contre le mildiou',
    type: 'PHYTO_TREATMENT',
    darDays: 7,
    inputs: [{ itemId: farm.fungicide.id, quantity: 2 }],
  });

  const complete = (id: string, values: object = {}, person = farm.manager) =>
    call('post', `tasks/${id}/complete`, person, {
      completedOn: DAY,
      inputs: farm.plan.inputs,
      ...values,
    });

  async function readItem(id: string): Promise<StockItemDetailDto> {
    const { body } = await call('get', `stock/items/${id}`, farm.manager);
    return body as StockItemDetailDto;
  }

  describe('planning', () => {
    it('keeps who does what, where and when, without touching the stock', async () => {
      const task = await create({ labor: HOURS }, farm.technician);
      expect(task).toMatchObject({
        title: 'Urée au tallage',
        status: 'TODO',
        parcelId: farm.parcel.id,
        herdId: null,
        assignedTo: { fullName: 'Youssef Amrani' },
        scheduledDate: '2026-12-28',
        completedOn: null,
        labor: { ...HOURS, unitCost: null },
        laborCost: null,
        totalCost: null,
        inputs: [{ name: 'Urée', unit: 'KG', quantity: 40, cost: null }],
      });
      expect(task.inputs[0].dosePerHectare).toBeCloseTo(
        40 / farm.parcel.areaHectares,
        2,
      );
      expect((await readItem(farm.urea.id)).quantity).toBe(100);
    });

    it('accepts the work of a herd', async () => {
      const task = await create({
        type: 'CLEANING',
        parcelId: null,
        herdId: farm.herdId,
        inputs: [],
      });
      expect(task).toMatchObject({ herdId: farm.herdId, parcelId: null });
      const { body } = await call(
        'delete',
        `herds/${farm.herdId}`,
        farm.manager,
      ).expect(409);
      expect(body.code).toBe('HERD_HAS_TASKS');
    });

    it.each<[string, string, () => object]>([
      ['no target', 'parcelId', () => ({ parcelId: null })],
      ['two targets', 'parcelId', () => ({ herdId: farm.herdId })],
      ['feeding a parcel', 'type', () => ({ type: 'FEEDING' })],
      ['a stranger', 'assignedToId', () => ({ assignedToId: NOBODY })],
      [
        'a treatment without DAR',
        'darDays',
        () => ({ ...treatment(), darDays: null }),
      ],
      [
        'a treatment without product',
        'inputs',
        () => ({ ...treatment(), inputs: [] }),
      ],
      [
        'a phytosanitary product outside of a treatment',
        'inputs',
        () => ({ inputs: treatment().inputs }),
      ],
      [
        'a vaccine',
        'inputs',
        () => ({ inputs: [{ itemId: farm.vaccine.id, quantity: 1 }] }),
      ],
      [
        'the same item twice',
        'inputs',
        () => ({ inputs: [...farm.plan.inputs, ...farm.plan.inputs] }),
      ],
      [
        'water in a fertilization',
        'waterVolumeM3',
        () => ({ waterVolumeM3: 5 }),
      ],
      [
        'a day that does not exist',
        'scheduledDate',
        () => ({ scheduledDate: '2026-02-30' }),
      ],
      [
        'labor without its cost',
        'labor.unitCost',
        () => ({ labor: { quantity: 1, unit: 'DAY' } }),
      ],
      ['a list with nothing in it', 'inputs.0', () => ({ inputs: [null] })],
    ])('refuses %s', async (_, field, values) => {
      const { body } = await call('post', 'tasks', farm.manager, {
        ...farm.plan,
        ...values(),
      }).expect(400);
      expect(
        body.fields.map(({ field }: { field: string }) => field),
      ).toContain(field);
    });

    it('refuses what belongs to another farm, and hides its tasks', async () => {
      const task = await create();
      const other = await createFarm();
      for (const values of [
        { parcelId: other.parcel.id },
        { inputs: [{ itemId: other.urea.id, quantity: 1 }] },
      ]) {
        await call('post', 'tasks', farm.manager, {
          ...farm.plan,
          ...values,
        }).expect(404);
      }
      await call('post', 'tasks', farm.manager, {
        ...farm.plan,
        assignedToId: other.manager.user.id,
      }).expect(400);
      const path = `tasks/${task.id}`;
      await call('get', path, other.manager).expect(404);
      await call('put', path, other.manager, other.plan).expect(404);
      await call('post', `${path}/complete`, other.manager, {
        completedOn: DAY,
        inputs: [],
      }).expect(404);
      await call('post', `${path}/cancel`, other.manager).expect(404);
      await call('delete', path, other.manager).expect(404);
      const { body } = await call('get', 'tasks', other.manager).expect(200);
      expect(body).toEqual([]);
    });

    it('corrects a task until it is closed, then deletes a mistake', async () => {
      const { id } = await create();
      const { body } = await call('put', `tasks/${id}`, farm.technician, {
        ...farm.plan,
        type: 'WEEDING',
        title: 'Binage',
        inputs: [],
      }).expect(200);
      expect(body).toMatchObject({ title: 'Binage', inputs: [] });
      await call('post', `tasks/${id}/cancel`, farm.technician).expect(200);
      const refused = await call('put', `tasks/${id}`, farm.manager, farm.plan);
      expect(refused.body.code).toBe('TASK_CLOSED');
      const reopened = await call(
        'post',
        `tasks/${id}/reopen`,
        farm.technician,
      );
      expect(reopened.body.status).toBe('TODO');
      await call('delete', `tasks/${id}`, farm.technician).expect(403);
      await call('delete', `tasks/${id}`, farm.manager).expect(204);
    });

    it('lists what remains, a month, or the history of a parcel', async () => {
      const done = await create({ scheduledDate: '2027-01-15' });
      await complete(done.id).expect(200);
      const open = await create({ scheduledDate: '2027-01-10' });
      const ids = async (query: string) => {
        const { body } = await call('get', `tasks${query}`, farm.manager);
        return (body as TaskDto[]).map(({ id }) => id);
      };
      expect(await ids('')).toEqual([open.id]);
      // Done in December, although it was planned in January.
      expect(await ids('?month=2026-12')).toEqual([done.id]);
      expect(await ids('?month=2027-01')).toEqual([open.id]);
      expect(await ids(`?parcelId=${farm.parcel.id}`)).toHaveLength(2);
      expect(await ids(`?herdId=${farm.herdId}`)).toEqual([]);
      await call('get', 'tasks?month=2026-13', farm.manager).expect(400);
    });
  });

  describe('validation', () => {
    it('takes what was really used from the stock, and counts the cost', async () => {
      const { id } = await create();
      const { body } = await complete(id, {
        inputs: [{ itemId: farm.urea.id, quantity: 35 }],
        labor: LABOR,
      }).expect(200);
      expect(body).toMatchObject({
        status: 'COMPLETED',
        completedOn: DAY,
        laborCost: 300,
        totalCost: 440,
        inputs: [{ quantity: 35, cost: 140 }],
      });
      const item = await readItem(farm.urea.id);
      expect(item).toMatchObject({ quantity: 65, undoableId: null });
      expect(item.movements[0]).toMatchObject({
        type: 'OUT',
        reason: 'USE',
        quantity: 35,
        totalCost: 140,
        date: DAY,
        task: { id, title: 'Urée au tallage' },
      });
      // The crop of that day keeps the cost.
      const refused = await call(
        'patch',
        `parcels/${farm.parcel.id}`,
        farm.manager,
        { crop: null },
      ).expect(409);
      expect(refused.body.code).toBe('CROP_IN_USE');
    });

    it('hides the prices from a technician, and keeps the one of the labor', async () => {
      const { id } = await create({ labor: LABOR });
      const { body } = await complete(
        id,
        { labor: { ...HOURS, quantity: 4 } },
        farm.technician,
      ).expect(200);
      expect(body).toMatchObject({
        labor: { quantity: 4, unit: 'DAY', unitCost: null },
        laborCost: null,
        totalCost: null,
        inputs: [{ cost: null }],
      });
      const seen = await call('get', `tasks/${id}`, farm.manager);
      expect(seen.body).toMatchObject({
        labor: { quantity: 4, unitCost: LABOR.unitCost },
        laborCost: 4 * LABOR.unitCost,
      });
    });

    it('keeps the price through the corrections of a technician', async () => {
      const { id } = await create({ labor: LABOR });
      const correct = (labor: object | null, person = farm.technician) =>
        call('put', `tasks/${id}`, person, { ...farm.plan, labor });
      await correct(LABOR).expect(403);
      await correct(null).expect(200);
      await correct({ ...HOURS, quantity: 2 }).expect(200);
      const { body } = await call('get', `tasks/${id}`, farm.manager);
      expect(body.laborCost).toBe(2 * LABOR.unitCost);
      // The price of a day is not that of an hour.
      await correct({ quantity: 6, unit: 'HOUR' }).expect(200);
      const changed = await call('get', `tasks/${id}`, farm.manager);
      expect(changed.body.labor).toEqual({
        quantity: 6,
        unit: 'HOUR',
        unitCost: null,
      });
      expect(changed.body.laborCost).toBeNull();
    });

    it('lets the manager alone price the labor of a finished task', async () => {
      const { id } = await create({}, farm.technician);
      await complete(id, { labor: HOURS }, farm.technician).expect(200);
      const price = (person: SessionDto, unitCost: unknown = 120) =>
        call('patch', `tasks/${id}/labor-price`, person, { unitCost });
      await price(farm.technician).expect(403);
      await price((await createFarm()).manager).expect(404);
      await price(farm.manager, -1).expect(400);
      const { body } = await price(farm.manager).expect(200);
      expect(body.laborCost).toBe(HOURS.quantity * 120);
      const bare = await create();
      const refused = await call(
        'patch',
        `tasks/${bare.id}/labor-price`,
        farm.manager,
        { unitCost: 120 },
      ).expect(409);
      expect(refused.body.code).toBe('NO_LABOR');
    });

    it('writes nothing at all when one item is missing', async () => {
      const seeds = await createItem(farm.manager, {
        name: 'Semence',
        category: 'SEED',
        entry: null,
      });
      const { id } = await create();
      const { body } = await complete(id, {
        inputs: [
          { itemId: farm.urea.id, quantity: 10 },
          { itemId: seeds.id, quantity: 1 },
        ],
      }).expect(409);
      expect(body.code).toBe('NOT_ENOUGH_STOCK');
      expect((await readItem(farm.urea.id)).quantity).toBe(100);
      const after = await call('get', `tasks/${id}`, farm.manager);
      expect(after.body).toMatchObject({ status: 'TODO', completedOn: null });
    });

    it('happens once, even when it is sent twice', async () => {
      const { id } = await create();
      const answers = await Promise.all([complete(id), complete(id)]);
      expect(
        answers.map(({ status }) => status).toSorted((a, b) => a - b),
      ).toEqual([200, 409]);
      expect((await readItem(farm.urea.id)).quantity).toBe(60);
    });

    it('never takes more than the stock, nor blocks, with several tasks at once', async () => {
      const seeds = await createItem(farm.manager, {
        name: 'Semence',
        category: 'SEED',
      });
      const inputs = [
        { itemId: farm.urea.id, quantity: 40 },
        { itemId: seeds.id, quantity: 40 },
      ];
      const tasks = await Promise.all([1, 2, 3, 4].map(() => create()));
      const answers = await Promise.all(
        tasks.map(({ id }, index) =>
          complete(id, { inputs: index % 2 ? inputs : inputs.toReversed() }),
        ),
      );
      expect(
        answers.map(({ status }) => status).toSorted((a, b) => a - b),
      ).toEqual([200, 200, 409, 409]);
      expect((await readItem(farm.urea.id)).quantity).toBe(20);
      expect((await readItem(seeds.id)).quantity).toBe(20);
    });

    it('goes back in stock once, even when it is reopened twice', async () => {
      const { id } = await create();
      await complete(id).expect(200);
      const reopen = () => call('post', `tasks/${id}/reopen`, farm.manager);
      const answers = await Promise.all([reopen(), reopen()]);
      expect(
        answers.map(({ status }) => status).toSorted((a, b) => a - b),
      ).toEqual([200, 409]);
      const { quantity, movements } = await readItem(farm.urea.id);
      expect(quantity).toBe(100);
      expect(movements).toHaveLength(3);
    });

    it('leaves the stock equal to its journal, whatever comes at once', async () => {
      const { id: ureaId } = farm.urea;
      const [first, second, done] = await Promise.all(
        [1, 2, 3].map(() => create()),
      );
      await complete(done.id).expect(200);
      const move = (values: object) =>
        call('post', `stock/items/${ureaId}/movements`, farm.manager, {
          date: DAY,
          ...values,
        });
      const answers = await Promise.all([
        complete(first.id),
        complete(second.id),
        call('post', `tasks/${done.id}/reopen`, farm.manager),
        move({ reason: 'PURCHASE', quantity: 30, unitCost: 9 }),
        move({ reason: 'USE', quantity: 25 }),
        move({ reason: 'LOSS', quantity: 15.5 }),
        move({ reason: 'COUNT', quantity: 51.7 }),
        move({ reason: 'PURCHASE', quantity: 12.25, unitCost: 2.5 }),
      ]);
      // Each one is written whole or refused for want of stock, never half done.
      for (const { status, body } of answers) {
        if (status >= 400) expect(body.code).toBe('NOT_ENOUGH_STOCK');
      }
      const prisma = app.get(PrismaService);
      const item = await prisma.inputItem.findUniqueOrThrow({
        where: { id: ureaId },
        include: { stockMovements: { orderBy: { position: 'asc' } } },
      });
      const written = answers.filter(({ status }) => status < 400).length;
      expect(item.stockMovements).toHaveLength(2 + written);
      const { quantity, unitCost } = levelOf(item.stockMovements);
      expect(item.quantityInStock.toNumber()).toBe(quantity.toNumber());
      expect(item.unitCost.toNumber()).toBe(unitCost.toNumber());
      const inJournal = item.stockMovements.reduce(
        (sum, { type, quantity: moved }) =>
          type === 'IN' ? sum + moved.toNumber() : sum - moved.toNumber(),
        0,
      );
      expect(inJournal).toBeCloseTo(quantity.toNumber(), 3);
    });

    it.each([
      ['a day to come', { completedOn: '2999-01-01' }],
      ['no list of inputs', { inputs: undefined }],
      ['water in a fertilization', { waterVolumeM3: 3 }],
    ])('refuses %s', async (_, values) => {
      const { id } = await create();
      await complete(id, values).expect(400);
    });

    it('puts the inputs back at their price when the manager reopens it', async () => {
      const { id } = await create();
      await complete(id).expect(200);
      // Bought since: the price of the stock is no longer the one of the task.
      await call(
        'post',
        `stock/items/${farm.urea.id}/movements`,
        farm.manager,
        {
          reason: 'PURCHASE',
          date: DAY,
          quantity: 60,
          unitCost: 8,
        },
      ).expect(201);
      await call('post', `tasks/${id}/reopen`, farm.technician).expect(403);
      const { body } = await call(
        'post',
        `tasks/${id}/reopen`,
        farm.manager,
      ).expect(200);
      expect(body).toMatchObject({
        status: 'IN_PROGRESS',
        completedOn: null,
        totalCost: null,
      });
      // 100 kg at 4 DH and 60 kg at 8 DH.
      expect(await readItem(farm.urea.id)).toMatchObject({
        quantity: 160,
        unitCost: 5.5,
        movements: [
          { type: 'IN', reason: 'RETURN', totalCost: 160 },
          {},
          {},
          {},
        ],
      });
      const again = await complete(id, {
        inputs: [{ itemId: farm.urea.id, quantity: 10 }],
      }).expect(200);
      expect(again.body.totalCost).toBe(55);
      expect((await readItem(farm.urea.id)).quantity).toBe(150);
      await call('post', `tasks/${id}/reopen`, farm.manager).expect(200);
      expect((await readItem(farm.urea.id)).quantity).toBe(160);
      const kept = await call('delete', `tasks/${id}`, farm.manager);
      expect(kept.body.code).toBe('TASK_IN_USE');
    });

    it('blocks a harvest until the end of the DAR', async () => {
      const spray = await create(treatment());
      const { body } = await complete(spray.id, {
        darDays: 7,
        inputs: treatment().inputs,
      }).expect(200);
      expect(body.darEndDate).toBe('2026-12-27');
      const harvest = await create({ type: 'HARVEST', inputs: [] });
      const harvestOn = (completedOn: string) =>
        complete(harvest.id, { completedOn, inputs: [] });
      const refused = await harvestOn('2026-12-26').expect(409);
      expect(refused.body.code).toBe('DAR_ACTIVE');
      await harvestOn('2026-12-27').expect(200);
    });

    it('blocks a harvest written down once done, and keeps nothing of it', async () => {
      const spray = await create(treatment());
      await complete(spray.id, {
        darDays: 7,
        inputs: treatment().inputs,
      }).expect(200);
      const harvest = {
        title: 'Moisson',
        type: 'HARVEST',
        parcelId: farm.parcel.id,
        assignedToId: farm.technician.user.id,
        inputs: [],
      };
      const record = (completedOn: string) =>
        call('post', 'tasks/done', farm.technician, {
          ...harvest,
          completedOn,
        });
      const { body } = await record('2026-12-26').expect(409);
      expect(body.code).toBe('DAR_ACTIVE');
      const { body: history } = await call(
        'get',
        `tasks?parcelId=${farm.parcel.id}`,
        farm.manager,
      );
      expect((history as TaskDto[]).map(({ id }) => id)).toEqual([spray.id]);
      await record('2026-12-27').expect(201);
    });

    it('is refused on an archived parcel, which can still be cancelled', async () => {
      const { id } = await create();
      await call(
        'post',
        `parcels/${farm.parcel.id}/archive`,
        farm.manager,
      ).expect(200);
      const { body } = await complete(id).expect(409);
      expect(body.code).toBe('PARCEL_ARCHIVED');
      await call('post', `tasks/${id}/cancel`, farm.manager).expect(200);
    });
  });

  describe('health of the parcels', () => {
    const MILDEW = {
      kind: 'DISEASE',
      name: 'Mildiou',
      severity: 'HIGH',
      observedOn: DAY,
    };
    const readHealth = async () => {
      const { body } = await call(
        'get',
        `parcels/${farm.parcel.id}`,
        farm.manager,
      );
      return (body as ParcelDto).health;
    };

    it('follows what the team reports, until it is over', async () => {
      const path = `parcels/${farm.parcel.id}/issues`;
      expect(await readHealth()).toEqual({ level: 'GOOD', issues: [] });
      const { body } = await call('post', path, farm.technician, MILDEW).expect(
        201,
      );
      await call('post', path, farm.manager, {
        ...MILDEW,
        kind: 'PEST',
        name: 'Pucerons',
        severity: 'LOW',
      }).expect(201);
      expect(body).toMatchObject([
        { name: 'Mildiou', resolvedOn: null, reportedBy: 'Youssef Amrani' },
      ]);
      expect(await readHealth()).toEqual({
        level: 'POOR',
        issues: ['Mildiou', 'Pucerons'],
      });
      const issue = `${path}/${body[0].id}`;
      await call('put', issue, farm.technician, {
        ...MILDEW,
        resolvedOn: '2026-12-19',
      }).expect(400);
      await call('put', issue, farm.technician, {
        ...MILDEW,
        resolvedOn: '2026-12-29',
      }).expect(200);
      expect(await readHealth()).toEqual({
        level: 'WATCH',
        issues: ['Pucerons'],
      });
      await call('delete', issue, farm.technician).expect(403);
      await call('delete', issue, farm.manager).expect(200);
    });

    it('stays in its farm', async () => {
      const path = `parcels/${farm.parcel.id}/issues`;
      const { body } = await call('post', path, farm.manager, MILDEW);
      const other = await createFarm();
      await call('get', path, other.manager).expect(404);
      await call('post', path, other.manager, MILDEW).expect(404);
      // Its own parcel, with the issue of someone else.
      await call(
        'put',
        `parcels/${other.parcel.id}/issues/${body[0].id}`,
        other.manager,
        MILDEW,
      ).expect(404);
    });
  });
});
