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
import type { HarvestLotDto } from '../src/harvests/harvest.dto.js';
import type { ParcelDto } from '../src/parcels/parcel.dto.js';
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

describe('Harvests', () => {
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
        email: `harvest-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  /** A farm with a technician, a parcel of tomatoes and a fungicide in stock. */
  async function createFarm(type = 'INDIVIDUAL') {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type,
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

  const LOT = {
    harvestDate: dayIn(0),
    quantityKg: 1250.5,
    qualityGrade: 'A',
  };

  const declare = (values: object = {}, person = farm.manager) =>
    call('post', `parcels/${farm.parcelId}/harvests`, person, {
      ...LOT,
      ...values,
    });

  async function planTreatment(darDays: number): Promise<string> {
    const { body } = await call('post', 'tasks', farm.manager, {
      title: 'Contre le mildiou',
      type: 'PHYTO_TREATMENT',
      parcelId: farm.parcelId,
      assignedToId: farm.technician.user.id,
      scheduledDate: dayIn(0),
      darDays,
      inputs: [{ itemId: farm.fungicideId, quantity: 2 }],
    }).expect(201);
    return body.id as string;
  }

  const finish = (id: string, completedOn: string, darDays: number) =>
    call('post', `tasks/${id}/complete`, farm.manager, {
      completedOn,
      darDays,
      inputs: [{ itemId: farm.fungicideId, quantity: 2 }],
    });

  async function treat(completedOn: string, darDays: number): Promise<string> {
    const id = await planTreatment(darDays);
    await finish(id, completedOn, darDays).expect(200);
    return id;
  }

  const readParcel = async (): Promise<ParcelDto> => {
    const { body } = await call(
      'get',
      `parcels/${farm.parcelId}`,
      farm.manager,
    ).expect(200);
    return body as ParcelDto;
  };

  describe('declaration', () => {
    it('gives the lot a code, its crop and its value', async () => {
      const { body } = await declare({ estimatedPricePerKg: 3.2 }).expect(201);
      expect(body).toMatchObject({
        ...LOT,
        parcelId: farm.parcelId,
        cropCode: 'TOMATO',
        season: seasonOf(dayIn(0)),
        estimatedPricePerKg: 3.2,
        actualPricePerKg: null,
        value: 4001.6,
        brokenDar: null,
      });
      expect((body as HarvestLotDto).lotCode).toMatch(/^ARDI-\w{4}-\w{4}$/);
      const list = await call('get', 'harvests', farm.manager).expect(200);
      expect(list.body).toEqual([body]);
      // The crop of a lot can no longer disappear.
      const refused = await call(
        'patch',
        `parcels/${farm.parcelId}`,
        farm.manager,
        { crop: null },
      ).expect(409);
      expect(refused.body.code).toBe('CROP_IN_USE');
    });

    it('lets a technician declare and correct a lot, without its prices', async () => {
      await declare({ estimatedPricePerKg: 3 }, farm.technician).expect(403);
      const { body } = await declare({}, farm.technician).expect(201);
      const path = `harvests/${body.id}`;
      await call('put', path, farm.manager, {
        ...LOT,
        estimatedPricePerKg: 3,
        actualPricePerKg: 4,
      }).expect(200);
      const corrected = await call('put', path, farm.technician, {
        ...LOT,
        quantityKg: 100,
      }).expect(200);
      expect(corrected.body).toMatchObject({
        quantityKg: 100,
        estimatedPricePerKg: null,
        actualPricePerKg: null,
        value: null,
      });
      const kept = await call('get', path, farm.manager).expect(200);
      expect(kept.body).toMatchObject({ actualPricePerKg: 4, value: 400 });
      await call('delete', path, farm.technician).expect(403);
      await call('delete', path, farm.manager).expect(204);
      const { body: gone } = await call('get', path, farm.manager).expect(404);
      expect(gone.code).toBe('HARVEST_NOT_FOUND');
    });

    it.each([
      ['a day to come', 'harvestDate', { harvestDate: dayIn(1) }],
      ['nothing harvested', 'quantityKg', { quantityKg: 0 }],
      ['an unknown quality', 'qualityGrade', { qualityGrade: 'D' }],
      ['a negative price', 'estimatedPricePerKg', { estimatedPricePerKg: -1 }],
    ])('refuses %s', async (_, field, values) => {
      const { body } = await declare(values).expect(400);
      expect(
        body.fields.map(({ field }: { field: string }) => field),
      ).toContain(field);
    });

    it('refuses a day without a crop, and an archived parcel', async () => {
      const { body } = await declare({ harvestDate: dayIn(-200) }).expect(409);
      expect(body.code).toBe('NO_CROP_ON_DAY');
      const lot = await declare().expect(201);
      await call(
        'post',
        `parcels/${farm.parcelId}/archive`,
        farm.manager,
      ).expect(200);
      for (const refused of [
        await declare(),
        await call('put', `harvests/${lot.body.id}`, farm.manager, LOT),
        await call('delete', `harvests/${lot.body.id}`, farm.manager),
      ]) {
        expect(refused.status).toBe(409);
        expect(refused.body.code).toBe('PARCEL_ARCHIVED');
      }
    });

    it('goes to the crop that ends, on the day the next one is sown', async () => {
      await call('post', `parcels/${farm.parcelId}/next-season`, farm.manager, {
        endDate: dayIn(0),
        crop: { code: 'CHICKPEA', sowingDate: dayIn(0) },
      }).expect(200);
      const { body } = await declare().expect(201);
      expect(body.cropCode).toBe('TOMATO');
    });

    it('hides the lots of another farm', async () => {
      const { body: lot } = await declare().expect(201);
      const { manager: stranger } = await createFarm();
      const path = `harvests/${lot.id}`;
      await call('get', path, stranger).expect(404);
      await call('put', path, stranger, LOT).expect(404);
      await call('delete', path, stranger).expect(404);
      await declare({}, stranger).expect(404);
      for (const query of ['', `?parcelId=${farm.parcelId}`]) {
        const { body } = await call('get', `harvests${query}`, stranger);
        expect(body).toEqual([]);
      }
      await request(app.getHttpServer()).get('/api/harvests').expect(401);
    });
  });

  describe('pre-harvest interval (DAR)', () => {
    it('blocks every lot until its last day', async () => {
      const taskId = await treat(dayIn(-6), 7);
      const { body } = await declare().expect(409);
      expect(body.code).toBe('DAR_ACTIVE');
      expect(body.message).toContain(dayIn(1));
      await declare({ harvestDate: dayIn(-6) }, farm.technician).expect(409);
      // Harvested before the treatment.
      await declare({ harvestDate: dayIn(-7) }).expect(201);
      expect((await readParcel()).dar).toEqual({
        taskId,
        title: 'Contre le mildiou',
        treatedOn: dayIn(-6),
        endDate: dayIn(1),
      });
    });

    it('allows the harvest again on the day it ends', async () => {
      await treat(dayIn(-7), 7);
      await declare().expect(201);
      expect((await readParcel()).dar).toBeNull();
    });

    it('accepts an interval of 0 day', async () => {
      await treat(dayIn(0), 0);
      const { body } = await declare().expect(201);
      expect(body.brokenDar).toBeNull();
    });

    it('keeps the longest one when several run', async () => {
      await treat(dayIn(-1), 30);
      await treat(dayIn(0), 3);
      expect((await readParcel()).dar?.endDate).toBe(dayIn(29));
      await declare().expect(409);
    });

    it('does not count a treatment that is only planned', async () => {
      await planTreatment(30);
      await declare().expect(201);
    });

    it('cannot be avoided by moving a lot to another day', async () => {
      await treat(dayIn(-3), 7);
      const { body } = await declare({ harvestDate: dayIn(-10) }).expect(201);
      const moved = await call(
        'put',
        `harvests/${body.id}`,
        farm.manager,
        LOT,
      ).expect(409);
      expect(moved.body.code).toBe('DAR_ACTIVE');
    });

    it('marks a lot when a treatment before it is written down too late', async () => {
      const { body: lot } = await declare().expect(201);
      const taskId = await treat(dayIn(-2), 7);
      const read = async () =>
        (await call('get', `harvests/${lot.id}`, farm.manager)).body
          .brokenDar as HarvestLotDto['brokenDar'];
      expect(await read()).toMatchObject({ taskId, endDate: dayIn(5) });
      const save = (values: object) =>
        call('put', `harvests/${lot.id}`, farm.manager, { ...LOT, ...values });
      await save({ actualPricePerKg: 4 }).expect(200);
      await save({ harvestDate: dayIn(-1) }).expect(409);
      await call('post', `tasks/${taskId}/reopen`, farm.manager).expect(200);
      expect(await read()).toBeNull();
    });

    it('concerns the treated parcel only, until the treatment is reopened', async () => {
      const taskId = await treat(dayIn(0), 7);
      const { body: other } = await call('post', 'parcels', farm.manager, {
        name: 'Bir Sud',
        polygon: POLYGON,
        soilType: 'HAMRI',
        irrigationSystem: 'DRIP',
        crop: { code: 'TOMATO', sowingDate: dayIn(-120) },
      }).expect(201);
      await call(
        'post',
        `parcels/${other.id}/harvests`,
        farm.manager,
        LOT,
      ).expect(201);
      await declare().expect(409);
      // Refused whole: no lot waits somewhere.
      const { body: lots } = await call(
        'get',
        `harvests?parcelId=${farm.parcelId}`,
        farm.manager,
      );
      expect(lots).toEqual([]);
      await call('post', `tasks/${taskId}/reopen`, farm.manager).expect(200);
      await declare().expect(201);
    });

    it('never lets a lot and a treatment pass each other', async () => {
      const taskId = await planTreatment(7);
      const [lot, treatment] = await Promise.all([
        declare(),
        finish(taskId, dayIn(0), 7),
      ]);
      expect(treatment.status).toBe(200);
      // Either the treatment came first, or the lot tells that it was covered.
      if (lot.status === 409) {
        expect(lot.body.code).toBe('DAR_ACTIVE');
        return;
      }
      expect(lot.status).toBe(201);
      const { body } = await call(
        'get',
        `harvests/${lot.body.id}`,
        farm.manager,
      );
      expect(body.brokenDar).toMatchObject({ taskId });
    });
  });

  describe('public page', () => {
    const scan = (code: string) =>
      request(app.getHttpServer()).get(`/api/public/lots/${code}`);

    const work = async (type: string, completedOn: string) => {
      const { body } = await call('post', 'tasks', farm.manager, {
        title: 'Avec Youssef',
        type,
        parcelId: farm.parcelId,
        assignedToId: farm.technician.user.id,
        scheduledDate: completedOn,
        inputs: [],
      }).expect(201);
      const path = `tasks/${body.id}/complete`;
      await call('post', path, farm.manager, {
        completedOn,
        inputs: [],
      }).expect(200);
    };

    it('tells the history of the lot, and nothing else', async () => {
      await work('IRRIGATION', dayIn(-40));
      await work('IRRIGATION', dayIn(-20));
      await work('OTHER', dayIn(-15));
      await treat(dayIn(-10), 7);
      const { body: lot } = await declare({
        harvestDate: dayIn(-1),
        estimatedPricePerKg: 3.2,
        actualPricePerKg: 4,
      }).expect(201);
      // After the harvest: it is not about this lot.
      await work('IRRIGATION', dayIn(0));
      const { body } = await scan(lot.lotCode.toLowerCase()).expect(200);
      // Exact, so that a private field added later makes this test fail.
      expect(body).toEqual({
        kind: 'CROP',
        lotCode: lot.lotCode,
        cropCode: 'TOMATO',
        harvestDate: dayIn(-1),
        qualityGrade: 'A',
        region: 'MARRAKECH_SAFI',
        cooperative: null,
        isDarRespected: true,
        treatment: { treatedOn: dayIn(-10), endDate: dayIn(-3) },
        steps: [
          { type: 'SOWING', count: 1, from: dayIn(-120), to: dayIn(-120) },
          { type: 'IRRIGATION', count: 2, from: dayIn(-40), to: dayIn(-20) },
          {
            type: 'PHYTO_TREATMENT',
            count: 1,
            from: dayIn(-10),
            to: dayIn(-10),
          },
        ],
      });
    });

    it('gives the name of a cooperative only', async () => {
      farm = await createFarm('COOPERATIVE');
      const { body: lot } = await declare().expect(201);
      const { body } = await scan(lot.lotCode).expect(200);
      expect(body).toMatchObject({
        cooperative: 'Domaine Idrissi',
        treatment: null,
      });
    });

    it('says when the interval was not respected', async () => {
      const { body: lot } = await declare().expect(201);
      await treat(dayIn(-2), 7);
      const { body } = await scan(lot.lotCode).expect(200);
      expect(body).toMatchObject({
        isDarRespected: false,
        treatment: { treatedOn: dayIn(-2), endDate: dayIn(5) },
      });
    });

    it('does not show the planting of an orchard, nor its older years', async () => {
      await call('patch', `parcels/${farm.parcelId}`, farm.manager, {
        crop: { code: 'OLIVE', sowingDate: dayIn(-2000) },
      }).expect(200);
      await work('IRRIGATION', dayIn(-400));
      await work('WEEDING', dayIn(-30));
      const { body: lot } = await declare().expect(201);
      const { body } = await scan(lot.lotCode).expect(200);
      expect(body.steps).toEqual([
        { type: 'WEEDING', count: 1, from: dayIn(-30), to: dayIn(-30) },
      ]);
    });

    it('answers 404 to a code that does not exist, or no longer', async () => {
      const { body: lot } = await declare().expect(201);
      await call('delete', `harvests/${lot.id}`, farm.manager).expect(204);
      for (const code of [lot.lotCode, 'ARDI-2222-2222', '%00', lot.id]) {
        const { body } = await scan(code).expect(404);
        expect(body.code).toBe('LOT_NOT_FOUND');
      }
    });
  });
});
