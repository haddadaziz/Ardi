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
import type { UserRole } from '../src/generated/prisma/client.js';
import type {
  HerdHealthDetailDto,
  HerdHealthDto,
} from '../src/animal-health/animal-health.dto.js';
import type { HerdDetailDto } from '../src/livestock/herd.dto.js';

import type { StockItemDetailDto } from '../src/stock/stock.dto.js';
import type { TaskDto } from '../src/tasks/task.dto.js';
import { verifyEmail } from './database/verify-email.js';

const DAY = 86_400_000;
/** The rules depend on today: a fixed date would grow old. */
const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY).toLocaleDateString('en-CA', {
    timeZone: 'Africa/Casablanca',
  });

describe('Animal health', () => {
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
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    { accessToken }: SessionDto,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);

  async function register(role: UserRole): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Salma Idrissi',
        email: `health-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  async function managerWithFarm(): Promise<SessionDto> {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    }).expect(201);
    return manager;
  }

  async function technicianOf(manager: SessionDto): Promise<SessionDto> {
    const technician = await register('TECHNICIAN');
    await verifyEmail(app, technician);
    const { body } = await call('post', 'invitations', manager, {
      email: technician.user.email,
    }).expect(201);
    await call('post', `invitations/${body.id}/accept`, technician).expect(204);
    return technician;
  }

  /** Hens in a batch, two cows followed one by one, and two veterinary products. */
  async function createFarm() {
    const manager = await managerWithFarm();
    const technician = await technicianOf(manager);
    const hens = await createHerd(manager, {
      name: 'Pondeuses',
      species: 'POULTRY',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: daysAgo(90), quantity: 400 },
    });
    const cows = await createHerd(manager, {
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    const [first, second] = [
      await addCow(manager, cows.id, 'MA 01'),
      await addCow(manager, cows.id, 'MA 02'),
    ];
    const item = async (name: string, category: string) => {
      const { body } = await call('post', 'stock/items', manager, {
        name,
        category,
        unit: 'UNIT',
        lowStockThreshold: 0,
        entry: { quantity: 1000, unitCost: 2, date: daysAgo(100) },
      }).expect(201);
      return (body as StockItemDetailDto).id;
    };
    return {
      manager,
      technician,
      hens: hens.id,
      cows: cows.id,
      first,
      second,
      vaccine: await item('Vaccin Newcastle', 'VETERINARY'),
      feed: await item('Orge', 'FEED'),
    };
  }

  async function createHerd(manager: SessionDto, values: object) {
    const { body } = await call('post', 'herds', manager, values).expect(201);
    return body as HerdDetailDto;
  }

  async function addCow(manager: SessionDto, herdId: string, tag: string) {
    const { body } = await call('post', `herds/${herdId}/animals`, manager, {
      tagNumber: tag,
      sex: 'FEMALE',
      entryType: 'PURCHASE',
      entryDate: daysAgo(90),
    }).expect(201);
    const { animals } = body as HerdDetailDto;
    return animals.find(({ tagNumber }) => tagNumber === tag)!.id;
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  let farm: Farm;

  beforeEach(async () => {
    farm = await createFarm();
  });

  const vaccination = () => ({
    title: 'Vaccin Newcastle',
    type: 'VACCINATION',
    herdId: farm.hens,
    assignedToId: farm.technician.user.id,
    inputs: [{ itemId: farm.vaccine, quantity: 400 }],
    withdrawal: { meatDays: 0, eggDays: 0 },
  });

  const treatment = (values: object = {}) => ({
    title: 'Antibiotique contre la mammite',
    type: 'VET_TREATMENT',
    herdId: farm.cows,
    assignedToId: farm.manager.user.id,
    inputs: [{ itemId: farm.vaccine, quantity: 5 }],
    durationDays: 3,
    dosage: '1 mL pour 10 kg',
    withdrawal: { meatDays: 28, milkDays: 4 },
    ...values,
  });

  /** For the hens: 3 days of treatment, then 7 for the meat and 5 for the eggs. */
  const hensTreatment = (values: object = {}) =>
    treatment({
      herdId: farm.hens,
      withdrawal: { meatDays: 7, eggDays: 5 },
      ...values,
    });

  async function record(values: object, person = farm.manager) {
    const { body } = await call('post', 'tasks/done', person, values).expect(
      201,
    );
    return body as TaskDto;
  }

  const refuse = async (values: object, field: string) => {
    const { body } = await call('post', 'tasks/done', farm.manager, {
      completedOn: daysAgo(1),
      ...values,
    }).expect(400);
    expect(body.fields.map((one: { field: string }) => one.field)).toContain(
      field,
    );
  };

  const move = (herdId: string, values: object, person = farm.manager) =>
    call('post', `herds/${herdId}/movements`, person, {
      date: daysAgo(0),
      ...values,
    });

  async function healthOf(herdId: string): Promise<HerdHealthDetailDto> {
    const { body } = await call(
      'get',
      `herds/${herdId}/health`,
      farm.manager,
    ).expect(200);
    return body as HerdHealthDetailDto;
  }

  async function stockOf(id: string): Promise<number> {
    const { body } = await call('get', `stock/items/${id}`, farm.manager);
    return (body as StockItemDetailDto).quantity;
  }

  describe('cares', () => {
    it('are planned, then take their product from the stock once done', async () => {
      const { body: planned } = await call('post', 'tasks', farm.technician, {
        ...vaccination(),
        scheduledDate: daysAgo(-3),
      }).expect(201);
      expect(planned).toMatchObject({
        status: 'TODO',
        withdrawal: { meatDays: 0, milkDays: null, eggDays: 0 },
        withdrawalEnds: null,
      });
      expect((await healthOf(farm.hens)).nextCare?.id).toBe(planned.id);
      const { body: done } = await call(
        'post',
        `tasks/${planned.id}/complete`,
        farm.technician,
        {
          completedOn: daysAgo(0),
          inputs: [{ itemId: farm.vaccine, quantity: 390 }],
          withdrawal: { meatDays: 0, eggDays: 0 },
        },
      ).expect(200);
      expect(done).toMatchObject({
        status: 'COMPLETED',
        withdrawalEnds: { meat: daysAgo(0), milk: null, egg: daysAgo(0) },
        totalCost: null,
      });
      expect(await stockOf(farm.vaccine)).toBe(610);
      const health = await healthOf(farm.hens);
      expect(health).toMatchObject({ withdrawals: [], nextCare: null });
    });

    it('create their reminder, that goes away when the care is reopened', async () => {
      const task = await record({
        ...vaccination(),
        completedOn: daysAgo(1),
        nextOn: daysAgo(-20),
      });
      expect(task.reminder?.scheduledDate).toBe(daysAgo(-20));
      const reminder = await call(
        'get',
        `tasks/${task.reminder!.id}`,
        farm.manager,
      ).expect(200);
      expect(reminder.body).toMatchObject({
        title: 'Vaccin Newcastle',
        type: 'VACCINATION',
        status: 'TODO',
        herdId: farm.hens,
        inputs: [{ itemId: farm.vaccine, quantity: 400 }],
        withdrawal: { meatDays: 0, milkDays: null, eggDays: 0 },
      });
      const { body } = await call(
        'post',
        `tasks/${task.id}/reopen`,
        farm.manager,
      ).expect(200);
      expect(body).toMatchObject({ reminder: null, withdrawalEnds: null });
      await call('get', `tasks/${task.reminder!.id}`, farm.manager).expect(404);
      expect(await stockOf(farm.vaccine)).toBe(1000);
    });

    it('refuse what is missing or does not suit them', async () => {
      await refuse(treatment({ withdrawal: null }), 'withdrawal');
      await refuse(treatment({ withdrawal: { meatDays: 28 } }), 'milkDays');
      await refuse(
        treatment({ withdrawal: { meatDays: -1, milkDays: 1 } }),
        'withdrawal.meatDays',
      );
      await refuse(treatment({ dosage: ' ' }), 'dosage');
      await refuse(treatment({ inputs: [] }), 'inputs');
      await refuse(treatment({ nextOn: daysAgo(1) }), 'nextOn');
      await refuse(hensTreatment({ animalIds: [farm.first] }), 'animalIds');
      await refuse(
        {
          ...treatment({ type: 'CLEANING', durationDays: null, dosage: null }),
          withdrawal: null,
        },
        'inputs',
      );
      expect(await stockOf(farm.vaccine)).toBe(1000);
    });

    it('are written down whole, or not at all', async () => {
      const { body } = await call('post', 'tasks/done', farm.manager, {
        ...hensTreatment({
          inputs: [{ itemId: farm.vaccine, quantity: 1001 }],
        }),
        completedOn: daysAgo(0),
      }).expect(409);
      expect(body.code).toBe('NOT_ENOUGH_STOCK');
      const tasks = await call(
        'get',
        `tasks?herdId=${farm.hens}&isCare=true`,
        farm.manager,
      );
      expect(tasks.body).toEqual([]);
    });

    it('do not treat an animal that is not there', async () => {
      await move(farm.cows, {
        type: 'DEATH',
        date: daysAgo(10),
        animalIds: [farm.first],
      }).expect(201);
      const values = treatment({ animalIds: [farm.first] });
      await refuse({ ...values, completedOn: daysAgo(5) }, 'animalIds');
      // It was still alive on that day: the health record can be completed later.
      const before = await record({ ...values, completedOn: daysAgo(12) });
      expect(before.animals).toHaveLength(1);
      const all = await record({ ...treatment(), completedOn: daysAgo(5) });
      expect(all.animals).toEqual([{ id: farm.second, tagNumber: 'MA 02' }]);
      const { body } = await call('post', 'tasks/done', farm.manager, {
        ...hensTreatment(),
        completedOn: daysAgo(200),
      }).expect(409);
      expect(body.code).toBe('NO_ANIMAL_ON_DAY');
    });

    it('keep their animals from being deleted', async () => {
      await record({
        ...treatment({ animalIds: [farm.first] }),
        completedOn: daysAgo(50),
      });
      const path = (id: string) => `herds/${farm.cows}/animals/${id}`;
      const { body } = await call(
        'delete',
        path(farm.first),
        farm.manager,
      ).expect(409);
      expect(body.code).toBe('ANIMAL_HAS_CARE');
      await call('delete', path(farm.second), farm.manager).expect(200);
    });
  });

  describe('withdrawal period', () => {
    it('forbids to sell or slaughter a batch, until its last day', async () => {
      const task = await record({
        ...hensTreatment(),
        completedOn: daysAgo(8),
      });
      // Three days of treatment: the last dose was given 6 days ago.
      expect(task.withdrawalEnds).toEqual({
        meat: daysAgo(-1),
        milk: null,
        egg: daysAgo(1),
      });
      expect((await healthOf(farm.hens)).withdrawals).toEqual([
        {
          product: 'MEAT',
          endDate: daysAgo(-1),
          care: { taskId: task.id, title: task.title, treatedOn: daysAgo(8) },
          animals: [],
        },
      ]);
      for (const type of ['SALE', 'SLAUGHTER']) {
        const { body } = await move(farm.hens, { type, quantity: 10 }).expect(
          409,
        );
        expect(body.code).toBe('WITHDRAWAL_ACTIVE');
      }
      await move(farm.hens, { type: 'DEATH', quantity: 1 }).expect(201);
      await move(farm.hens, {
        type: 'SALE',
        quantity: 10,
        date: daysAgo(9),
      }).expect(201);
    });

    it('is over on the day written, and lifted when the care is reopened', async () => {
      const over = await record({
        ...hensTreatment(),
        completedOn: daysAgo(9),
      });
      expect(over.withdrawalEnds?.meat).toBe(daysAgo(0));
      await move(farm.hens, { type: 'SALE', quantity: 1 }).expect(201);
      const { id } = await record({
        ...hensTreatment(),
        completedOn: daysAgo(0),
      });
      await move(farm.hens, { type: 'SALE', quantity: 1 }).expect(409);
      await call('post', `tasks/${id}/reopen`, farm.manager).expect(200);
      await move(farm.hens, { type: 'SALE', quantity: 1 }).expect(201);
    });

    it('gives each animal its own period and its own care', async () => {
      for (const [animalId, day] of [
        [farm.first, 2],
        [farm.second, 1],
      ] as const) {
        await record({
          ...treatment({ animalIds: [animalId], title: `Soin ${day}` }),
          completedOn: daysAgo(day),
        });
      }
      const [meat] = (await healthOf(farm.cows)).withdrawals;
      expect(meat).toMatchObject({
        endDate: daysAgo(-29),
        care: { title: 'Soin 1' },
        animals: [
          { endDate: daysAgo(-28), care: { title: 'Soin 2' } },
          { endDate: daysAgo(-29), care: { title: 'Soin 1' } },
        ],
      });
    });

    it('concerns the treated animals only, and follows them', async () => {
      await record({
        ...treatment({ animalIds: [farm.first] }),
        completedOn: daysAgo(2),
      });
      const health = await healthOf(farm.cows);
      expect(health.withdrawals.map(({ product }) => product)).toEqual([
        'MEAT',
        'MILK',
      ]);
      expect(health.withdrawals[0].animals).toEqual([
        expect.objectContaining({
          id: farm.first,
          tagNumber: 'MA 01',
          endDate: daysAgo(-28),
        }),
      ]);
      const other = await createHerd(farm.manager, {
        name: 'Taries',
        species: 'CATTLE',
        tracking: 'INDIVIDUAL',
      });
      await move(farm.cows, {
        type: 'TRANSFER',
        toHerdId: other.id,
        animalIds: [farm.first],
      }).expect(201);
      expect((await healthOf(farm.cows)).withdrawals).toEqual([]);
      expect((await healthOf(other.id)).withdrawals).toHaveLength(2);
      const sell = (herdId: string, id: string) =>
        move(herdId, { type: 'SALE', animalIds: [id] });
      await sell(other.id, farm.first).expect(409);
      await sell(farm.cows, farm.second).expect(201);
    });

    it('follows a batch that joins another one', async () => {
      await record({ ...hensTreatment(), completedOn: daysAgo(1) });
      const other = await createHerd(farm.manager, {
        name: 'Réforme',
        species: 'POULTRY',
        tracking: 'BATCH',
        entry: { type: 'PURCHASE', date: daysAgo(30), quantity: 20 },
      });
      await move(other.id, { type: 'SALE', quantity: 1 }).expect(201);
      await move(farm.hens, {
        type: 'TRANSFER',
        toHerdId: other.id,
        quantity: 50,
      }).expect(201);
      await move(other.id, { type: 'SALE', quantity: 1 }).expect(409);
      expect((await healthOf(other.id)).withdrawals).toHaveLength(2);
    });

    it('flags a sale made before the care was written down', async () => {
      await move(farm.hens, {
        type: 'SALE',
        quantity: 10,
        date: daysAgo(3),
      }).expect(201);
      expect((await healthOf(farm.hens)).brokenExits).toEqual([]);
      const { id } = await record({
        ...hensTreatment(),
        completedOn: daysAgo(5),
      });
      expect((await healthOf(farm.hens)).brokenExits).toMatchObject([
        { type: 'SALE', quantity: 10, date: daysAgo(3), care: { taskId: id } },
      ]);
    });

    it('cannot be skipped by a sale at the same moment', async () => {
      const [care, sale] = await Promise.all([
        call('post', 'tasks/done', farm.manager, {
          ...hensTreatment(),
          completedOn: daysAgo(0),
        }),
        move(farm.hens, { type: 'SALE', quantity: 10 }),
      ]);
      expect(care.status).toBe(201);
      const { brokenExits } = await healthOf(farm.hens);
      expect([201, 409]).toContain(sale.status);
      expect(brokenExits).toHaveLength(sale.status === 201 ? 1 : 0);
    });
  });

  describe('diseases and mortality', () => {
    const DISEASE = {
      name: 'Mammite',
      severity: 'HIGH',
      observedOn: daysAgo(2),
    };

    it('are reported by anyone, and removed by the manager', async () => {
      const path = `herds/${farm.cows}/diseases`;
      const { body } = await call('post', path, farm.technician, {
        ...DISEASE,
        animalId: farm.first,
      }).expect(201);
      const { diseases, sick } = body as HerdHealthDetailDto;
      expect(sick).toEqual(['Mammite']);
      expect(diseases[0]).toMatchObject({
        ...DISEASE,
        animalTag: 'MA 01',
        resolvedOn: null,
        reportedBy: 'Salma Idrissi',
      });
      const one = `${path}/${diseases[0].id}`;
      const cured = await call('put', one, farm.technician, {
        ...DISEASE,
        resolvedOn: daysAgo(0),
      }).expect(200);
      expect(cured.body).toMatchObject({
        sick: [],
        diseases: [{ animalId: farm.first }],
      });
      await call('put', one, farm.manager, {
        ...DISEASE,
        resolvedOn: daysAgo(5),
      }).expect(400);
      await call('delete', one, farm.technician).expect(403);
      await call('delete', one, farm.manager).expect(200);
      await call('delete', one, farm.manager).expect(404);
    });

    it('refuse an animal of another herd, or of a batch', async () => {
      for (const herdId of [farm.hens, farm.cows]) {
        await call('post', `herds/${herdId}/diseases`, farm.manager, {
          ...DISEASE,
          animalId: herdId === farm.hens ? farm.first : farm.hens,
        }).expect(400);
      }
    });

    it('raise an alert when too many animals die in a week', async () => {
      await move(farm.hens, { type: 'DEATH', quantity: 12 }).expect(201);
      expect((await healthOf(farm.hens)).mortality).toBeNull();
      await move(farm.hens, { type: 'DEATH', quantity: 1 }).expect(201);
      expect((await healthOf(farm.hens)).mortality).toEqual({
        deaths: 13,
        rate: 13 / 400,
      });
    });
  });

  it('shows nothing of another farm', async () => {
    const stranger = await managerWithFarm();
    await call('get', `herds/${farm.hens}/health`, stranger).expect(404);
    await call('post', `herds/${farm.hens}/diseases`, stranger, {
      name: 'Coccidiose',
      severity: 'LOW',
      observedOn: daysAgo(0),
    }).expect(404);
    await call('post', 'tasks/done', stranger, {
      ...hensTreatment(),
      completedOn: daysAgo(0),
    }).expect(404);
    const { body } = await call('get', 'animal-health', stranger).expect(200);
    expect(body).toEqual([]);
    const own = await call('get', 'animal-health', farm.technician).expect(200);
    expect(own.body as HerdHealthDto[]).toHaveLength(2);
  });

  it('is protected by the database itself', async () => {
    const prisma = app.get(PrismaService);
    const { id, farmId } = await prisma.herd.findUniqueOrThrow({
      where: { id: farm.hens },
    });
    const create = (values: object) =>
      prisma.task.create({
        data: {
          farmId,
          herdId: id,
          assignedToId: farm.manager.user.id,
          title: 'Soin',
          type: 'VET_TREATMENT',
          scheduledDate: new Date(),
          durationDays: 1,
          meatDays: 7,
          eggDays: 5,
          ...values,
        },
      });
    await create({});
    await expect(create({ eggDays: null })).rejects.toThrow();
    await expect(create({ milkDays: 1 })).rejects.toThrow();
    await expect(create({ meatDays: -1 })).rejects.toThrow();
    await expect(create({ durationDays: null })).rejects.toThrow();
    await expect(create({ type: 'CLEANING' })).rejects.toThrow();
    await expect(
      create({ status: 'COMPLETED', completedAt: new Date() }),
    ).rejects.toThrow();
  });
});
