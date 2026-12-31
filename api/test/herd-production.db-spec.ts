import type { ProfitabilityDto } from '../src/analytics/profitability.dto.js';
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
import type { BreedingDto } from '../src/livestock/breeding.dto.js';
import type { HerdFeedingDto } from '../src/livestock/feeding.dto.js';
import type { HerdDetailDto } from '../src/livestock/herd.dto.js';
import type { HerdProductionDto } from '../src/livestock/production.dto.js';
import type { HerdGrowthDto } from '../src/livestock/weighing.dto.js';
import type { StockItemDetailDto } from '../src/stock/stock.dto.js';
import type { TaskDto } from '../src/tasks/task.dto.js';
import { verifyEmail } from './database/verify-email.js';

const DAY = 86_400_000;
/** The rules depend on today: a fixed date would grow old. */
const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY).toLocaleDateString('en-CA', {
    timeZone: 'Africa/Casablanca',
  });
const after = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

describe('Feeding, breeding and production of the herds', () => {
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
    method: 'get' | 'post' | 'put' | 'delete',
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
        email: `herd-production${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  /** Hens and ewes in batches, two cows and a bull, and feed for all of them. */
  async function createFarm() {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    }).expect(201);
    const technician = await register('TECHNICIAN');
    await verifyEmail(app, technician);
    const { body: invitation } = await call('post', 'invitations', manager, {
      email: technician.user.email,
    }).expect(201);
    await call(
      'post',
      `invitations/${invitation.id}/accept`,
      technician,
    ).expect(204);

    const herd = async (values: object) => {
      const { body } = await call('post', 'herds', manager, values).expect(201);
      return (body as HerdDetailDto).id;
    };
    const hens = await herd({
      name: 'Bande',
      species: 'POULTRY',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: daysAgo(90), quantity: 100 },
    });
    const ewes = await herd({
      name: 'Brebis',
      species: 'SHEEP',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: daysAgo(300), quantity: 40 },
    });
    const cows = await herd({
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    const animal = async (tagNumber: string, sex: 'FEMALE' | 'MALE') => {
      const { body } = await call('post', `herds/${cows}/animals`, manager, {
        tagNumber,
        sex,
        breed: 'Holstein',
        entryType: 'INITIAL',
        entryDate: daysAgo(400),
      }).expect(201);
      return (body as HerdDetailDto).animals.find(
        (one) => one.tagNumber === tagNumber,
      )!.id;
    };
    const item = async (name: string, category: string, unit = 'KG') => {
      const { body } = await call('post', 'stock/items', manager, {
        name,
        category,
        unit,
        lowStockThreshold: 0,
        entry: { quantity: 100, unitCost: 4, date: daysAgo(100) },
      }).expect(201);
      return (body as StockItemDetailDto).id;
    };
    return {
      manager,
      technician,
      hens,
      ewes,
      cows,
      first: await animal('MA 01', 'FEMALE'),
      second: await animal('MA 02', 'FEMALE'),
      bull: await animal('MA 03', 'MALE'),
      feed: await item('Aliment', 'FEED'),
      urea: await item('Urée', 'FERTILIZER'),
      medicine: await item('Antibiotique', 'VETERINARY', 'UNIT'),
    };
  }

  const refusedField = (body: { fields?: { field: string }[] }) =>
    body.fields?.map(({ field }) => field);

  describe('Feeding', () => {
    const distribute = (
      user: SessionDto,
      herdId: string,
      itemId: string,
      quantity: number,
      day: number,
      durationDays?: number,
    ) =>
      call('post', 'tasks/done', user, {
        title: 'Ration',
        type: 'FEEDING',
        herdId,
        assignedToId: user.user.id,
        completedOn: daysAgo(day),
        inputs: [{ itemId, quantity }],
        durationDays,
      });

    it('takes the ration from the stock, and charges it to the herd', async () => {
      const { manager, technician, hens, ewes, feed } = await createFarm();
      const save = (herdId: string, quantityPerDay: number) =>
        call('put', `herds/${herdId}/ration`, manager, {
          lines: [{ itemId: feed, quantityPerDay }],
        }).expect(200);
      await save(hens, 12);
      const { body: shared } = await save(ewes, 8);
      // 100 kg for the 20 kg that both herds eat.
      expect((shared as HerdFeedingDto).ration).toMatchObject([
        { itemId: feed, quantityPerDay: 8, inStock: 100, daysLeft: 5 },
      ]);
      expect(shared).toMatchObject({ dailyCost: 32, fedUntil: null });

      const { body: task } = await distribute(
        technician,
        hens,
        feed,
        36,
        1,
        3,
      ).expect(201);
      expect(task as TaskDto).toMatchObject({
        durationDays: 3,
        totalCost: null,
      });
      const { body } = await call(
        'get',
        `herds/${hens}/feeding`,
        manager,
      ).expect(200);
      expect(body as HerdFeedingDto).toMatchObject({
        ration: [{ inStock: 64, daysLeft: 3 }],
        fedUntil: daysAgo(-1),
        monthCost: 144,
        distributions: [
          {
            taskId: task.id,
            days: 3,
            cost: 144,
            inputs: [{ name: 'Aliment', quantity: 36, unit: 'KG' }],
          },
        ],
      });

      // A mistake: the feed comes back, and the herd no longer pays for it.
      await call('post', `tasks/${task.id}/reopen`, manager).expect(200);
      const { body: undone } = await call(
        'get',
        `herds/${hens}/feeding`,
        manager,
      );
      expect(undone).toMatchObject({
        ration: [{ inStock: 100 }],
        fedUntil: null,
        monthCost: 0,
        distributions: [],
      });
    });

    it('counts the feed once in the costs of the farm, as livestock', async () => {
      const { manager, hens, feed } = await createFarm();
      const read = async () => {
        const { body } = await call(
          'get',
          'analytics/profitability',
          manager,
        ).expect(200);
        return (body as ProfitabilityDto).livestock;
      };
      const { body: task } = await distribute(
        manager,
        hens,
        feed,
        36,
        0,
        3,
      ).expect(201);
      expect(await read()).toMatchObject({ feedCost: 144, margin: -144 });
      await call('post', `tasks/${task.id}/reopen`, manager).expect(200);
      expect(await read()).toMatchObject({ feedCost: 0, margin: 0 });
    });

    it('refuses what the stock or the herd does not have', async () => {
      const { manager, hens, feed } = await createFarm();
      const { body } = await distribute(manager, hens, feed, 101, 0);
      expect(body.code).toBe('NOT_ENOUGH_STOCK');
      const { body: tooEarly } = await distribute(manager, hens, feed, 10, 95);
      expect(tooEarly.code).toBe('NO_ANIMAL_ON_DAY');
    });

    it('hides the costs from a technician, who does not change the ration', async () => {
      const { manager, technician, hens, feed, urea } = await createFarm();
      const save = (user: SessionDto, itemId: string) =>
        call('put', `herds/${hens}/ration`, user, {
          lines: [{ itemId, quantityPerDay: 12 }],
        });
      await save(technician, feed).expect(403);
      expect(refusedField((await save(manager, urea)).body)).toEqual(['lines']);
      await save(manager, feed).expect(200);
      const { body } = await call('get', `herds/${hens}/feeding`, technician);
      expect(body).toMatchObject({ dailyCost: null, monthCost: null });
      // Nobody wonders later what this herd was eating.
      const { body: used } = await call(
        'delete',
        `stock/items/${feed}`,
        manager,
      );
      expect(used.code).toBe('ITEM_IN_USE');
    });
  });

  describe('Breeding', () => {
    it('creates the calf when the cow gives birth, then takes it back', async () => {
      const farm = await createFarm();
      const { manager, technician, cows, first } = farm;
      const path = `herds/${cows}/breedings`;
      const { body: added } = await call('post', path, technician, {
        animalId: first,
        type: 'INSEMINATION',
        date: daysAgo(283),
        sire: 'Semence HO-77',
      }).expect(201);
      const [breeding] = added as BreedingDto[];
      expect(breeding).toMatchObject({
        animalTag: 'MA 01',
        status: 'EXPECTED',
        expectedOn: after(daysAgo(283), 283),
      });

      const birth = (young: object[], user = technician) =>
        call('post', `${path}/${breeding.id}/births`, user, {
          date: daysAgo(1),
          young,
        });
      const { body: taken } = await birth([
        { tagNumber: 'MA 02', sex: 'MALE' },
      ]);
      expect(taken.code).toBe('TAG_TAKEN');
      const { body: born } = await birth([
        { tagNumber: 'ma 10', sex: 'FEMALE', name: 'Amal' },
        { tagNumber: 'MA 11', sex: 'MALE' },
      ]).expect(201);
      expect((born as BreedingDto[])[0]).toMatchObject({
        status: 'BIRTH',
        closedOn: daysAgo(1),
        born: 2,
      });
      const { body: herd } = await call('get', `herds/${cows}`, manager);
      expect((herd as HerdDetailDto).headcount).toBe(5);
      expect(
        (herd as HerdDetailDto).animals.find(
          ({ tagNumber }) => tagNumber === 'MA 10',
        ),
      ).toMatchObject({
        name: 'Amal',
        motherTag: 'MA 01',
        birthDate: daysAgo(1),
        breed: 'Holstein',
      });
      expect((await birth([])).body.code).toBe('BREEDING_CLOSED');

      const reopen = (user: SessionDto) =>
        call('post', `${path}/${breeding.id}/reopen`, user);
      await reopen(technician).expect(403);
      const { body: refused } = await call(
        'delete',
        `${path}/${breeding.id}`,
        manager,
      );
      expect(refused.code).toBe('BREEDING_HAS_BIRTHS');
      const calf = (born as BreedingDto[])[0].young[0].id;
      const { body: weighed } = await call(
        'post',
        `herds/${cows}/weighings`,
        manager,
        { date: daysAgo(0), animals: [{ animalId: calf, weightKg: 38 }] },
      ).expect(201);
      expect((await reopen(manager)).body.code).toBe('YOUNG_HAVE_RECORDS');
      await call(
        'delete',
        `herds/${cows}/weighings/${(weighed as HerdGrowthDto).weighings[0].id}`,
        manager,
      ).expect(200);
      const { body: reopened } = await reopen(manager).expect(200);
      expect((reopened as BreedingDto[])[0]).toMatchObject({
        status: 'EXPECTED',
        born: 0,
      });
      const { body: before } = await call('get', `herds/${cows}`, manager);
      expect((before as HerdDetailDto).headcount).toBe(3);
    });

    it('closes the breeding before when the cow is bred again', async () => {
      const { manager, cows, first, second, bull } = await createFarm();
      const add = (animalId: string, day: number) =>
        call('post', `herds/${cows}/breedings`, manager, {
          animalId,
          type: 'MATING',
          date: daysAgo(day),
        });
      expect(refusedField((await add(bull, 60)).body)).toEqual(['animalId']);
      expect(refusedField((await add(first, 500)).body)).toEqual(['animalId']);
      await add(first, 60).expect(201);
      expect(refusedField((await add(first, 70)).body)).toEqual(['date']);
      const { body } = await add(first, 39).expect(201);
      const breedings = body as BreedingDto[];
      expect(breedings.map(({ status }) => status)).toEqual([
        'EXPECTED',
        'FAILED',
      ]);
      const { body: replaced } = await call(
        'post',
        `herds/${cows}/breedings/${breedings[1].id}/reopen`,
        manager,
      );
      expect(replaced.code).toBe('BREEDING_REPLACED');

      // Sold before the birth: nobody waits for it any more.
      await add(second, 30).expect(201);
      await call('post', `herds/${cows}/movements`, manager, {
        type: 'SALE',
        date: daysAgo(2),
        animalIds: [second],
      }).expect(201);
      const { body: expected } = await call('get', 'breedings', manager);
      expect(expected as BreedingDto[]).toMatchObject([{ animalId: first }]);
      const { body: all } = await call(
        'get',
        `herds/${cows}/breedings`,
        manager,
      );
      expect(
        (all as BreedingDto[]).find(({ animalId }) => animalId === second)
          ?.status,
      ).toBe('GONE');
      // The history of an animal is not erased with it.
      const { body: kept } = await call(
        'delete',
        `herds/${cows}/animals/${first}`,
        manager,
      );
      expect(kept.code).toBe('ANIMAL_HAS_RECORDS');
    });

    it('adds the lambs of a batch, birth after birth', async () => {
      const { manager, ewes, hens } = await createFarm();
      const add = (herdId: string, females: number) =>
        call('post', `herds/${herdId}/breedings`, manager, {
          females,
          type: 'MATING',
          date: daysAgo(155),
        });
      expect((await add(hens, 10)).body.code).toBe('HERD_LAYS_EGGS');
      expect(refusedField((await add(ewes, 41)).body)).toEqual(['females']);
      const { body: added } = await add(ewes, 30).expect(201);
      const { id } = (added as BreedingDto[])[0];
      const birth = (day: number, quantity: number, isOver = false) =>
        call('post', `herds/${ewes}/breedings/${id}/births`, manager, {
          date: daysAgo(day),
          quantity,
          isOver,
        });
      expect(refusedField((await birth(4, 0)).body)).toEqual(['quantity']);
      await birth(4, 12).expect(201);
      const { body } = await birth(1, 16, true).expect(201);
      expect((body as BreedingDto[])[0]).toMatchObject({
        status: 'BIRTH',
        born: 28,
        young: [],
      });
      const { body: herd } = await call('get', `herds/${ewes}`, manager);
      expect((herd as HerdDetailDto).headcount).toBe(68);
    });
  });

  describe('Production', () => {
    it('counts the eggs, and the laying rate from the hens present', async () => {
      const { manager, technician, hens } = await createFarm();
      const save = (day: number, values: object) =>
        call(
          'put',
          `herds/${hens}/productions/${daysAgo(day)}`,
          technician,
          values,
        );
      await call('post', `herds/${hens}/movements`, manager, {
        type: 'DEATH',
        date: daysAgo(3),
        quantity: 20,
      }).expect(201);
      expect(
        refusedField((await save(1, { quantity: 8, brokenEggs: 9 })).body),
      ).toEqual(['brokenEggs']);
      expect(refusedField((await save(1, { quantity: 8.5 })).body)).toEqual([
        'quantity',
      ]);
      expect((await save(200, { quantity: 80 })).body.code).toBe(
        'NO_ANIMAL_ON_DAY',
      );
      expect(refusedField((await save(-1, { quantity: 8 })).body)).toEqual([
        'date',
      ]);
      await save(5, { quantity: 90, brokenEggs: 2 }).expect(200);
      await save(1, { quantity: 700 }).expect(200);
      // Written again: the day is corrected, not added.
      const { body } = await save(1, { quantity: 72, brokenEggs: 1 }).expect(
        200,
      );
      expect(body as HerdProductionDto).toMatchObject({
        type: 'EGG',
        days: [
          { date: daysAgo(1), quantity: 72, perAnimal: 0.9, brokenEggs: 1 },
          { date: daysAgo(5), quantity: 90, perAnimal: 0.9, brokenEggs: 2 },
        ],
        week: { quantityPerDay: 81, perAnimal: 0.9 },
        weekBefore: null,
      });
      const path = `herds/${hens}/productions/${daysAgo(1)}`;
      await call('delete', path, technician).expect(403);
      await call('delete', path, manager).expect(200);
      await call('delete', path, manager).expect(404);
    });

    it('writes the milk of each cow, and marks the one under treatment', async () => {
      const farm = await createFarm();
      const { manager, cows, first, second, bull, medicine } = farm;
      await call('post', 'tasks/done', manager, {
        title: 'Mammite',
        type: 'VET_TREATMENT',
        herdId: cows,
        animalIds: [first],
        assignedToId: manager.user.id,
        completedOn: daysAgo(4),
        inputs: [{ itemId: medicine, quantity: 1 }],
        dosage: '1 injection',
        durationDays: 1,
        withdrawal: { meatDays: 0, milkDays: 3 },
      }).expect(201);
      const save = (day: number, values: object) =>
        call(
          'put',
          `herds/${cows}/productions/${daysAgo(day)}`,
          manager,
          values,
        );
      const milk = (animalId: string, quantity: number) => ({
        animalId,
        quantity,
      });
      expect(
        refusedField((await save(2, { animals: [milk(bull, 10)] })).body),
      ).toEqual(['animals']);
      expect(refusedField((await save(2, { quantity: 40 })).body)).toEqual([
        'animalCount',
      ]);
      await save(2, { quantity: 40, animalCount: 2 }).expect(200);
      const { body } = await save(2, {
        animals: [milk(first, 18.5), milk(second, 21.25)],
      }).expect(200);
      expect((body as HerdProductionDto).days).toEqual([
        {
          date: daysAgo(2),
          quantity: 39.75,
          animalCount: 2,
          perAnimal: 19.875,
          brokenEggs: null,
          withheld: 18.5,
          animals: [
            { ...milk(first, 18.5), tagNumber: 'MA 01', isWithheld: true },
            { ...milk(second, 21.25), tagNumber: 'MA 02', isWithheld: false },
          ],
        },
      ]);
      // In one tank, the milk of the treated cow is mixed with the others.
      const { body: tank } = await save(3, { quantity: 40, animalCount: 2 });
      expect((tank as HerdProductionDto).days[1].withheld).toBe(40);
      const { body: free } = await save(0, { quantity: 40, animalCount: 2 });
      expect((free as HerdProductionDto).days[0].withheld).toBe(0);
    });
  });

  describe('Weighings', () => {
    it('gives the daily gain of an animal, and follows it to another herd', async () => {
      const { manager, cows, first } = await createFarm();
      const weigh = (herdId: string, day: number, weightKg: number) =>
        call('post', `herds/${herdId}/weighings`, manager, {
          date: daysAgo(day),
          animals: [{ animalId: first, weightKg }],
        });
      await weigh(cows, 30, 400).expect(201);
      const { body: other } = await call('post', 'herds', manager, {
        name: 'Taries',
        species: 'CATTLE',
        tracking: 'INDIVIDUAL',
      }).expect(201);
      await call('post', `herds/${cows}/movements`, manager, {
        type: 'TRANSFER',
        date: daysAgo(20),
        animalIds: [first],
        toHerdId: other.id,
      }).expect(201);
      expect(refusedField((await weigh(cows, 0, 420)).body)).toEqual([
        'animals',
      ]);
      const { body } = await weigh(other.id, 0, 418).expect(201);
      expect((body as HerdGrowthDto).weighings).toMatchObject([
        { weightKg: 418, dailyGain: 600, animalTag: 'MA 01' },
        { weightKg: 400, dailyGain: null },
      ]);
    });

    it('works out how much feed a band of poultry needs to grow', async () => {
      const { manager, hens, feed } = await createFarm();
      const weigh = (day: number, weightKg: number, animalCount = 10) =>
        call('post', `herds/${hens}/weighings`, manager, {
          date: daysAgo(day),
          weightKg,
          animalCount,
        });
      expect(refusedField((await weigh(20, 0.8, 101)).body)).toEqual([
        'animalCount',
      ]);
      await weigh(20, 0.9).expect(201);
      await weigh(20, 1).expect(201);
      await call('post', 'tasks/done', manager, {
        title: 'Ration',
        type: 'FEEDING',
        herdId: hens,
        assignedToId: manager.user.id,
        completedOn: daysAgo(20),
        inputs: [{ itemId: feed, quantity: 90 }],
        durationDays: 10,
      }).expect(201);
      const { body } = await weigh(10, 1.5).expect(201);
      expect(body as HerdGrowthDto).toMatchObject({
        weighings: [{ dailyGain: 50 }, { weightKg: 1 }],
        conversion: { feedKg: 90, ratio: 1.8 },
      });
    });
  });

  it('hides everything from another farm', async () => {
    const { manager, cows, hens, first, feed } = await createFarm();
    const { body } = await call('post', `herds/${cows}/breedings`, manager, {
      animalId: first,
      type: 'MATING',
      date: daysAgo(10),
    }).expect(201);
    const { id } = (body as BreedingDto[])[0];
    const stranger = await createFarm();
    for (const path of ['feeding', 'breedings', 'productions', 'weighings']) {
      await call('get', `herds/${cows}/${path}`, stranger.manager).expect(404);
    }
    await call(
      'post',
      `herds/${stranger.cows}/breedings/${id}/failure`,
      stranger.manager,
      { date: daysAgo(0) },
    ).expect(404);
    await call('put', `herds/${hens}/ration`, stranger.manager, {
      lines: [],
    }).expect(404);
    await call('put', `herds/${stranger.hens}/ration`, stranger.manager, {
      lines: [{ itemId: feed, quantityPerDay: 1 }],
    }).expect(400);
    await call('post', `herds/${stranger.cows}/weighings`, stranger.manager, {
      date: daysAgo(0),
      animals: [{ animalId: first, weightKg: 400 }],
    }).expect(400);
    const { body: expected } = await call('get', 'breedings', stranger.manager);
    expect(expected).toEqual([]);
  });
});
