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
import type { AnimalLotDto } from '../src/harvests/animal-lot.dto.js';
import type { HerdDetailDto } from '../src/livestock/herd.dto.js';
import { verifyEmail } from './database/verify-email.js';

const DAY = 86_400_000;
/** The rules depend on today: a fixed date would grow old. */
const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY).toLocaleDateString('en-CA', {
    timeZone: 'Africa/Casablanca',
  });

describe('Lots of eggs and milk', () => {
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
        email: `animal-lot${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  /** Hens in a batch, and two cows. */
  async function createFarm(type = 'INDIVIDUAL') {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type,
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
    const cows = await herd({
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    const animal = async (tagNumber: string, sex = 'FEMALE') => {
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
    const { body: medicine } = await call('post', 'stock/items', manager, {
      name: 'Antibiotique',
      category: 'VETERINARY',
      unit: 'UNIT',
      lowStockThreshold: 0,
      entry: { quantity: 100, unitCost: 4, date: daysAgo(100) },
    }).expect(201);
    return {
      manager,
      technician,
      medicine: medicine.id as string,
      hens,
      cows,
      first: await animal('MA 01'),
      second: await animal('MA 02'),
    };
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  let farm: Farm;

  beforeEach(async () => {
    farm = await createFarm();
  });

  const declare = (
    herdId: string,
    first: number,
    last: number,
    values: object = {},
    user = farm.manager,
  ) =>
    call('post', `herds/${herdId}/lots`, user, {
      firstDay: daysAgo(first),
      lastDay: daysAgo(last),
      quantity: 60,
      qualityGrade: 'A',
      ...values,
    });

  const treat = (herdId: string, day: number, values: object = {}) =>
    call('post', 'tasks/done', farm.manager, {
      title: 'Antibiotique',
      type: 'VET_TREATMENT',
      herdId,
      assignedToId: farm.technician.user.id,
      completedOn: daysAgo(day),
      inputs: [{ itemId: farm.medicine, quantity: 1 }],
      dosage: '1 dose',
      durationDays: 1,
      withdrawal:
        herdId === farm.hens
          ? { meatDays: 0, eggDays: 3 }
          : { meatDays: 0, milkDays: 3 },
      ...values,
    }).expect(201);

  const codeOf = ({ body }: { body: { code?: string } }) => body.code;

  it('are declared from the days of a herd, and priced by the manager', async () => {
    const { hens, manager, technician } = farm;
    const { body } = await declare(hens, 7, 1, {
      estimatedPricePerUnit: 1.1,
      actualPricePerUnit: 1.125,
    }).expect(201);
    const lot = body as AnimalLotDto;
    expect(lot).toMatchObject({
      herdId: hens,
      type: 'EGG',
      firstDay: daysAgo(7),
      lastDay: daysAgo(1),
      quantity: 60,
      value: 67.5,
      brokenWithdrawal: null,
    });
    const hidden = {
      estimatedPricePerUnit: null,
      actualPricePerUnit: null,
      value: null,
    };
    const { body: seen } = await call('get', 'animal-lots', technician);
    expect(seen).toEqual([{ ...lot, ...hidden }]);
    await declare(hens, 1, 1, { estimatedPricePerUnit: 1 }, technician).expect(
      403,
    );

    // A technician corrects the lot: the prices stay.
    const change = (user: SessionDto, values: object) =>
      call('put', `animal-lots/${lot.id}`, user, {
        firstDay: daysAgo(7),
        lastDay: daysAgo(1),
        quantity: 50,
        qualityGrade: 'B',
        ...values,
      });
    const { body: corrected } = await change(technician, {}).expect(200);
    expect(corrected).toMatchObject({ quantity: 50, ...hidden });
    const { body: read } = await call('get', `animal-lots/${lot.id}`, manager);
    expect(read).toMatchObject({ actualPricePerUnit: 1.125, value: 56.25 });

    const { body: kept } = await call('delete', `herds/${hens}`, manager);
    expect(kept.code).toBe('HERD_HAS_RECORDS');
    await call('delete', `animal-lots/${lot.id}`, technician).expect(403);
    await call('delete', `animal-lots/${lot.id}`, manager).expect(204);
    await call('get', `animal-lots/${lot.id}`, manager).expect(404);
  });

  it('refuse days and quantities that cannot be', async () => {
    const { hens, cows } = farm;
    const refused = async (...values: Parameters<typeof declare>) => {
      const { body } = await declare(...values).expect(400);
      return (body.fields as { field: string }[]).map(({ field }) => field);
    };
    expect(await refused(hens, 1, 3)).toEqual(['lastDay']);
    expect(await refused(hens, 40, 3)).toEqual(['firstDay']);
    expect(await refused(hens, 1, -1)).toEqual(['lastDay']);
    expect(await refused(hens, 1, 1, { quantity: 1.5 })).toEqual(['quantity']);
    expect(codeOf(await declare(hens, 91, 80).expect(409))).toBe(
      'NO_ANIMAL_ON_DAY',
    );
    await declare(cows, 1, 1, { quantity: 1.5 }).expect(201);
  });

  it('refuse the eggs of a treated batch, and mark a lot treated late', async () => {
    const { hens, manager } = farm;
    const { body: before } = await declare(hens, 9, 5).expect(201);
    await treat(hens, 6);
    // Treated on day 6 for three days: free again on day 3.
    expect(codeOf(await declare(hens, 4, 1).expect(409))).toBe(
      'WITHDRAWAL_ACTIVE',
    );
    await declare(hens, 3, 1).expect(201);

    const path = `animal-lots/${before.id}`;
    const { body: marked } = await call('get', path, manager).expect(200);
    expect(marked.brokenWithdrawal).toMatchObject({
      title: 'Antibiotique',
      treatedOn: daysAgo(6),
      endDate: daysAgo(3),
    });
    // Sold all the same: its price can be written, not more eggs.
    const values = {
      firstDay: daysAgo(9),
      lastDay: daysAgo(5),
      quantity: 60,
      qualityGrade: 'A',
      actualPricePerUnit: 1,
    };
    await call('put', path, manager, values).expect(200);
    await call('put', path, manager, { ...values, quantity: 61 }).expect(409);
  });

  it('leave out the milk of a treated cow, but keep that of the others', async () => {
    const { cows, first, second, manager } = farm;
    await treat(cows, 5, { animalIds: [first] });
    expect(codeOf(await declare(cows, 4, 3).expect(409))).toBe('MILK_WITHHELD');
    for (const day of [4, 3]) {
      await call('put', `herds/${cows}/productions/${daysAgo(day)}`, manager, {
        animals: [
          { animalId: first, quantity: 20 },
          { animalId: second, quantity: 15.5 },
        ],
      }).expect(200);
    }
    await declare(cows, 4, 3, { quantity: 31.5 }).expect(409);
    await declare(cows, 4, 3, { quantity: 30 }).expect(201);
    // The same liters are not sold twice.
    await declare(cows, 4, 3, { quantity: 1.5 }).expect(409);
    await declare(cows, 4, 3, { quantity: 1 }).expect(201);
    await declare(cows, 2, 1, { quantity: 500 }).expect(201);
  });

  describe('public page', () => {
    const scan = (code: string) =>
      request(app.getHttpServer()).get(`/api/public/lots/${code}`);

    it('tells the life of the herd, and nothing private', async () => {
      const { hens } = farm;
      await treat(hens, 20);
      const { body: lot } = await declare(hens, 7, 1, {
        actualPricePerUnit: 1.2,
      }).expect(201);
      const { body } = await scan(lot.lotCode).expect(200);
      // Exact, so that a private field added later makes this test fail.
      expect(body).toEqual({
        kind: 'ANIMAL',
        lotCode: lot.lotCode,
        type: 'EGG',
        species: 'POULTRY',
        firstDay: daysAgo(7),
        lastDay: daysAgo(1),
        qualityGrade: 'A',
        region: 'MARRAKECH_SAFI',
        cooperative: null,
        isWithdrawalRespected: true,
        treatment: { treatedOn: daysAgo(20), endDate: daysAgo(17) },
        steps: [
          {
            type: 'VET_TREATMENT',
            count: 1,
            from: daysAgo(20),
            to: daysAgo(20),
          },
        ],
      });
      await treat(hens, 2);
      expect((await scan(lot.lotCode)).body).toMatchObject({
        isWithdrawalRespected: false,
        treatment: { treatedOn: daysAgo(2), endDate: daysAgo(-1) },
      });
    });

    it('gives the name of a cooperative only', async () => {
      farm = await createFarm('COOPERATIVE');
      const { body: lot } = await declare(farm.cows, 1, 1).expect(201);
      const { body } = await scan(lot.lotCode).expect(200);
      expect(body).toMatchObject({
        cooperative: 'Domaine Idrissi',
        treatment: null,
        steps: [],
      });
    });
  });

  it('stay out of reach of another farm', async () => {
    const { body: lot } = await declare(farm.hens, 1, 1).expect(201);
    const { manager } = await createFarm();
    const path = `animal-lots/${lot.id}`;
    expect((await call('get', 'animal-lots', manager)).body).toEqual([]);
    await call('get', path, manager).expect(404);
    await call('delete', path, manager).expect(404);
    await declare(farm.hens, 1, 1, {}, manager).expect(404);
  });
});
