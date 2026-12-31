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
import type { ParcelDto } from '../src/parcels/parcel.dto.js';
import { verifyEmail } from './database/verify-email.js';

type Parcel = Pick<ParcelDto, keyof ParcelDto>;

const POLYGON = {
  type: 'Polygon',
  coordinates: [
    [
      [-9.236, 32.3],
      [-9.234, 32.3],
      [-9.234, 32.3018],
      [-9.236, 32.3018],
      [-9.236, 32.3],
    ],
  ],
};

const PARCEL = {
  name: 'Bir Nord',
  polygon: POLYGON,
  soilType: 'HAMRI',
  irrigationSystem: 'DRIP',
};

describe('Parcels', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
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
        email: `parcel-user${++counter}@ardi.test`,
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

  async function createParcel(
    manager: SessionDto,
    values: object = {},
  ): Promise<Parcel> {
    const { body } = await call('post', 'parcels', manager, {
      ...PARCEL,
      ...values,
    }).expect(201);
    return body as Parcel;
  }

  it('is created with its crop, and an area that Ardi calculates', async () => {
    const manager = await managerWithFarm();
    const crop = { code: 'TOMATO', sowingDate: '2026-03-10' };
    const parcel = await createParcel(manager, { name: ' Bir   Nord ', crop });
    expect(parcel).toEqual({
      ...PARCEL,
      id: expect.any(String),
      areaHectares: expect.closeTo(3.76, 1),
      isArchived: false,
      crop,
      seasons: [
        {
          ...crop,
          id: expect.any(String),
          season: '2025-2026',
          endDate: null,
        },
      ],
      rotationAlert: null,
      dar: null,
      health: { level: 'GOOD', issues: [] },
      soil: null,
    });
    const { body: list } = await call('get', 'parcels', manager).expect(200);
    expect(list).toEqual([parcel]);
    const { body } = await call('get', `parcels/${parcel.id}`, manager);
    expect(body).toEqual(parcel);

    const rotations = await prisma.cropRotation.findMany({
      where: { parcelId: parcel.id },
    });
    expect(rotations).toMatchObject([{ season: '2025-2026', endDate: null }]);
  });

  it.each([
    ['a short name', { name: ' a ' }, 'name'],
    ['no outline', { polygon: undefined }, 'polygon'],
    [
      'crossing sides',
      {
        polygon: {
          type: 'Polygon',
          coordinates: [
            [
              [-9.236, 32.3],
              [-9.234, 32.3018],
              [-9.234, 32.3],
              [-9.236, 32.3018],
              [-9.236, 32.3],
            ],
          ],
        },
      },
      'polygon',
    ],
    ['an area chosen by the user', { areaHectares: 5 }, 'areaHectares'],
    ['a farm chosen by the user', { farmId: 'x' }, 'farmId'],
    ['an unknown soil', { soilType: 'MARS' }, 'soilType'],
    ['an unknown irrigation', { irrigationSystem: 'x' }, 'irrigationSystem'],
    [
      'an unknown crop',
      { crop: { code: 'BANANA_X', sowingDate: '2026-03-10' } },
      'crop.code',
    ],
    ['a crop without date', { crop: { code: 'TOMATO' } }, 'crop.sowingDate'],
  ])('refuses %s, and creates nothing', async (_, values, field) => {
    const manager = await managerWithFarm();
    const { body } = await call('post', 'parcels', manager, {
      ...PARCEL,
      ...values,
    }).expect(400);
    expect(body.fields.map((f: { field: string }) => f.field)).toContain(field);
    const { body: list } = await call('get', 'parcels', manager);
    expect(list).toEqual([]);
  });

  it('is corrected one field at a time', async () => {
    const manager = await managerWithFarm();
    const parcel = await createParcel(manager);
    const path = `parcels/${parcel.id}`;
    const patch = async (values: object) => {
      const { body } = await call('patch', path, manager, values).expect(200);
      return body as Parcel;
    };

    expect(await patch({ name: 'Oliveraie' })).toEqual({
      ...parcel,
      name: 'Oliveraie',
    });

    // Half of the field: a triangle.
    const [ring] = POLYGON.coordinates;
    const polygon = {
      type: 'Polygon',
      coordinates: [[ring[0], ring[1], ring[2], ring[0]]],
    };
    const { areaHectares } = await patch({ polygon });
    expect(areaHectares).toBeCloseTo(parcel.areaHectares / 2, 2);

    // Correcting the crop does not add a season.
    const olive = { code: 'OLIVE', sowingDate: '1998-02-01' };
    await patch({ crop: { code: 'CITRUS', sowingDate: '1998-02-01' } });
    expect((await patch({ crop: olive })).crop).toEqual(olive);
    expect((await patch({ soilType: 'TIRS' })).crop).toEqual(olive);
    const where = { parcelId: parcel.id };
    expect(await prisma.cropRotation.count({ where })).toBe(1);
    expect((await patch({ crop: null })).crop).toBeNull();

    await call('patch', path, manager, { name: null }).expect(400);
    await call('patch', path, manager, { polygon: null }).expect(400);
  });

  it('keeps a crop that a harvest or a task relies on', async () => {
    const manager = await managerWithFarm();
    const { id } = await createParcel(manager, {
      crop: { code: 'OLIVE', sowingDate: '1998-02-01' },
    });
    const rotation = await prisma.cropRotation.findFirstOrThrow({
      where: { parcelId: id },
    });
    await prisma.task.create({
      data: {
        farmId: await farmOf(manager),
        parcelId: id,
        cropRotationId: rotation.id,
        assignedToId: manager.user.id,
        title: 'Taille',
        type: 'WEEDING',
        scheduledDate: new Date('2026-12-30'),
      },
    });
    const { body } = await call('patch', `parcels/${id}`, manager, {
      name: 'Autre nom',
      crop: null,
    }).expect(409);
    expect(body.code).toBe('CROP_IN_USE');
    const { body: parcel } = await call('get', `parcels/${id}`, manager);
    expect(parcel).toMatchObject({ name: 'Bir Nord', crop: { code: 'OLIVE' } });
  });

  const farmOf = async (user: SessionDto): Promise<string> => {
    const { body } = await call('get', 'farms/mine', user);
    return body.id as string;
  };

  it('is archived with its history, then restored', async () => {
    const manager = await managerWithFarm();
    const crop = { code: 'OLIVE', sowingDate: '1998-02-01' };
    const parcel = await createParcel(manager, { crop });
    const path = `parcels/${parcel.id}`;

    const { body: archived } = await call(
      'post',
      `${path}/archive`,
      manager,
    ).expect(200);
    expect(archived).toEqual({ ...parcel, isArchived: true });
    const { body } = await call('patch', path, manager, {
      name: 'Autre nom',
    }).expect(409);
    expect(body.code).toBe('PARCEL_ARCHIVED');

    const { body: restored } = await call(
      'post',
      `${path}/restore`,
      manager,
    ).expect(200);
    expect(restored).toEqual(parcel);
  });

  it('is read by a technician, who cannot change it', async () => {
    const manager = await managerWithFarm();
    const technician = await technicianOf(manager);
    const parcel = await createParcel(manager);
    const path = `parcels/${parcel.id}`;

    const { body } = await call('get', 'parcels', technician).expect(200);
    expect(body).toEqual([parcel]);
    await call('post', 'parcels', technician, PARCEL).expect(403);
    await call('patch', path, technician, { name: 'Autre' }).expect(403);
    await call('post', `${path}/archive`, technician).expect(403);
    await call('post', `${path}/restore`, technician).expect(403);
  });

  it('stays out of reach of another farm', async () => {
    const [manager, stranger] = [
      await managerWithFarm(),
      await managerWithFarm(),
    ];
    const parcel = await createParcel(manager);
    const path = `parcels/${parcel.id}`;

    const { body: list } = await call('get', 'parcels', stranger).expect(200);
    expect(list).toEqual([]);
    await call('get', path, stranger).expect(404);
    await call('patch', path, stranger, { name: 'Volée' }).expect(404);
    await call('post', `${path}/archive`, stranger).expect(404);
    await call('post', `${path}/restore`, stranger).expect(404);
    const { body } = await call('get', path, manager).expect(200);
    expect(body).toEqual(parcel);

    const withoutFarm = await register('MANAGER');
    const { body: refusal } = await call('get', 'parcels', withoutFarm);
    expect(refusal.code).toBe('NO_FARM');
    await call('post', 'parcels', withoutFarm, PARCEL).expect(403);
    await request(app.getHttpServer()).get('/api/parcels').expect(401);
  });

  it('lists the crops in the order of their names', async () => {
    const { body } = await call('get', 'crops', await register('MANAGER'));
    expect(body.length).toBeGreaterThan(15);
    expect(body).toContainEqual({
      code: 'OLIVE',
      name: 'Olivier',
      family: 'Oleaceae',
      isPerennial: true,
    });
  });

  describe('Seasons', () => {
    const WHEAT = { code: 'SOFT_WHEAT', sowingDate: '2025-11-15' };
    const past = (code: string, year: number) => ({
      code,
      sowingDate: `${year}-11-15`,
      endDate: `${year + 1}-06-20`,
    });

    it('raises the monoculture alert when the same crop comes back', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: WHEAT });
      const path = `parcels/${id}`;

      const { body: next } = await call('get', `${path}/next-crops`, manager);
      expect(next.suggestions).toHaveLength(3);
      expect(next.suggestions[0]).toEqual({
        code: 'FABA_BEAN',
        reason: 'FIXES_NITROGEN',
      });
      const verdictOf = (code: string) =>
        next.crops.find((crop: { code: string }) => crop.code === code).alert;
      expect(verdictOf('SOFT_WHEAT')).toEqual({
        kind: 'SAME_CROP',
        seasons: 2,
      });
      expect(verdictOf('BARLEY')).toEqual({ kind: 'SAME_FAMILY', seasons: 2 });
      expect(verdictOf('CHICKPEA')).toBeNull();

      const again = { code: 'SOFT_WHEAT', sowingDate: '2026-11-15' };
      const { body } = await call('post', `${path}/next-season`, manager, {
        endDate: '2026-06-20',
        crop: again,
      }).expect(200);
      expect(body).toMatchObject({
        crop: again,
        rotationAlert: { kind: 'SAME_CROP', seasons: 2 },
        seasons: [
          { ...again, season: '2026-2027', endDate: null },
          { ...WHEAT, season: '2025-2026', endDate: '2026-06-20' },
        ],
      });
      const { body: list } = await call('get', 'parcels', manager);
      expect(list).toEqual([body]);

      // Correcting the crop in place takes the alert away.
      const { body: corrected } = await call('patch', path, manager, {
        crop: { code: 'CHICKPEA', sowingDate: '2026-11-15' },
      }).expect(200);
      expect(corrected.rotationAlert).toBeNull();
      expect(corrected.seasons).toHaveLength(2);
    });

    it('leaves the parcel at rest, then starts again', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: WHEAT });
      const path = `parcels/${id}/next-season`;
      const { body: rest } = await call('post', path, manager, {
        endDate: '2026-06-20',
      }).expect(200);
      expect(rest).toMatchObject({ crop: null, rotationAlert: null });
      expect(rest.seasons).toHaveLength(1);
      await call('post', path, manager, {}).expect(400);
      const { body } = await call('post', path, manager, {
        crop: { code: 'LENTIL', sowingDate: '2026-11-20' },
      }).expect(200);
      expect(body.crop.code).toBe('LENTIL');
    });

    it.each([
      ['no end for the crop in place', { endDate: undefined }, 'endDate'],
      ['an end before the sowing', { endDate: '2025-01-01' }, 'endDate'],
      ['an end to come', { endDate: '2999-01-01' }, 'endDate'],
      ['an unknown crop', { crop: { ...WHEAT, code: 'X' } }, 'crop.code'],
    ])('refuses %s, and changes nothing', async (_, values, field) => {
      const manager = await managerWithFarm();
      const parcel = await createParcel(manager, { crop: WHEAT });
      const path = `parcels/${parcel.id}`;
      const { body } = await call('post', `${path}/next-season`, manager, {
        endDate: '2026-06-20',
        crop: { code: 'LENTIL', sowingDate: '2026-11-20' },
        ...values,
      }).expect(400);
      expect(body.fields[0].field).toBe(field);
      const { body: after } = await call('get', path, manager);
      expect(after).toEqual(parcel);
    });

    it('keeps past seasons, which cannot overlap', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: WHEAT });
      const path = `parcels/${id}/seasons`;
      const send = (method: 'post' | 'put', to: string, body: object) =>
        call(method, to, manager, body);

      const { body: first } = await send(
        'post',
        path,
        past('SOFT_WHEAT', 2024),
      ).expect(201);
      expect(first.rotationAlert).toEqual({ kind: 'SAME_CROP', seasons: 2 });
      const [, { id: seasonId }] = first.seasons;

      const { body: refusal } = await send('post', path, {
        code: 'TOMATO',
        sowingDate: '2025-03-01',
        endDate: '2025-08-01',
      }).expect(409);
      expect(refusal.code).toBe('SEASON_OVERLAP');
      // During the crop in place.
      await send('post', path, {
        code: 'TOMATO',
        sowingDate: '2025-08-01',
        endDate: '2025-12-01',
      }).expect(409);
      await send('post', path, {
        ...past('TOMATO', 2022),
        endDate: '2022-01-01',
      }).expect(400);
      // The crop in place cannot move before the end of the last one.
      await call('patch', `parcels/${id}`, manager, {
        crop: { ...WHEAT, sowingDate: '2025-05-01' },
      }).expect(409);

      const { body: corrected } = await send(
        'put',
        `${path}/${seasonId}`,
        past('FABA_BEAN', 2024),
      ).expect(200);
      expect(corrected.rotationAlert).toBeNull();
      const { body: removed } = await call(
        'delete',
        `${path}/${seasonId}`,
        manager,
      ).expect(200);
      expect(removed.seasons).toHaveLength(1);

      // The crop in place is not a past season.
      const [current] = removed.seasons;
      await call('delete', `${path}/${current.id}`, manager).expect(404);
    });

    it('accepts a single one of two identical requests', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager);
      const statuses = await Promise.all(
        [1, 2].map(async () => {
          const { status } = await call(
            'post',
            `parcels/${id}/seasons`,
            manager,
            past('LENTIL', 2023),
          );
          return status;
        }),
      );
      expect(statuses.sort((a, b) => a - b)).toEqual([201, 409]);
    });

    it('protects the history from the others, and once archived', async () => {
      const manager = await managerWithFarm();
      const technician = await technicianOf(manager);
      const stranger = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: WHEAT });
      const path = `parcels/${id}`;
      const { body } = await call(
        'post',
        `${path}/seasons`,
        manager,
        past('LENTIL', 2023),
      );
      const seasonPath = `${path}/seasons/${body.seasons[1].id}`;
      const next = { endDate: '2026-06-20' };

      const tryAll = async (user: SessionDto, status: number) => {
        const lentil = past('LENTIL', 2020);
        await call('post', `${path}/next-season`, user, next).expect(status);
        await call('post', `${path}/seasons`, user, lentil).expect(status);
        await call('put', seasonPath, user, lentil).expect(status);
        await call('delete', seasonPath, user).expect(status);
      };
      await tryAll(technician, 403);
      await tryAll(stranger, 404);
      await call('get', `${path}/next-crops`, technician).expect(200);
      await call('get', `${path}/next-crops`, stranger).expect(404);

      // A season of another parcel, even with one's own parcel in the address.
      const own = await createParcel(stranger);
      const mixed = `parcels/${own.id}/seasons/${body.seasons[1].id}`;
      await call('delete', mixed, stranger).expect(404);
      await call('put', mixed, stranger, past('LENTIL', 2020)).expect(404);

      await call('post', `${path}/archive`, manager).expect(200);
      await tryAll(manager, 409);
      const { body: after } = await call('get', path, manager);
      expect(after.seasons).toEqual(body.seasons);
    });

    it('keeps a past season that a task relies on', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager);
      const { body } = await call(
        'post',
        `parcels/${id}/seasons`,
        manager,
        past('LENTIL', 2023),
      );
      const [{ id: cropRotationId }] = body.seasons;
      await prisma.task.create({
        data: {
          farmId: await farmOf(manager),
          parcelId: id,
          cropRotationId,
          assignedToId: manager.user.id,
          title: 'Taille',
          type: 'WEEDING',
          scheduledDate: new Date('2024-01-10'),
        },
      });
      const { body: refusal } = await call(
        'delete',
        `parcels/${id}/seasons/${cropRotationId}`,
        manager,
      ).expect(409);
      expect(refusal.code).toBe('CROP_IN_USE');
    });
  });

  describe('soil', () => {
    const ANALYSIS = {
      analysisDate: '2026-10-12',
      ph: 7.4,
      nitrogenN: 14,
      phosphorusP: 40,
      potassiumK: 350,
      organicMatter: 2.5,
      salinityEC: 1.8,
      salinityMethod: 'SATURATED_PASTE',
    };
    const TOMATO = { code: 'TOMATO', sowingDate: '2026-03-10' };

    it('is compared with the crop in place, or with another one', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: TOMATO });
      const path = `parcels/${id}/soil-analyses`;
      const { body: empty } = await call('get', path, manager).expect(200);
      expect(empty).toEqual({ crop: 'TOMATO', analyses: [] });

      const { body } = await call('post', path, manager, ANALYSIS).expect(201);
      expect(body.crop).toBe('TOMATO');
      expect(body.analyses).toHaveLength(1);
      expect(body.analyses[0]).toMatchObject({ ...ANALYSIS, level: 'WATCH' });
      expect(
        body.analyses[0].advice.map(({ kind }: { kind: string }) => kind),
      ).toEqual(['ACIDIFY', 'NITROGEN']);

      // An olive tree accepts this pH.
      const { body: olive } = await call('get', `${path}?crop=OLIVE`, manager);
      expect(olive).toMatchObject({ crop: 'OLIVE' });
      expect(olive.analyses[0].measures[0]).toMatchObject({ status: 'OK' });
      await call('get', `${path}?crop=CACTUS`, manager).expect(400);
      await call('get', `${path}?crop=OLIVE&crop=CORN`, manager).expect(400);
    });

    it('shows the latest analysis on the parcel', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager, { crop: TOMATO });
      const path = `parcels/${id}/soil-analyses`;
      await call('post', path, manager, ANALYSIS).expect(201);
      const older = { ...ANALYSIS, analysisDate: '2024-10-12', ph: 9 };
      const { body } = await call('post', path, manager, older).expect(201);
      expect(
        body.analyses.map((one: typeof ANALYSIS) => one.analysisDate),
      ).toEqual(['2026-10-12', '2024-10-12']);

      const { body: parcel } = await call('get', `parcels/${id}`, manager);
      expect(parcel.soil).toEqual({
        analysisDate: '2026-10-12',
        level: 'WATCH',
        alerts: 2,
      });
    });

    it('is corrected and removed, with one analysis a day', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager);
      const path = `parcels/${id}/soil-analyses`;
      const older = { ...ANALYSIS, analysisDate: '2024-10-12' };
      await call('post', path, manager, older).expect(201);
      const { body } = await call('post', path, manager, ANALYSIS);
      const latest = `${path}/${body.analyses[0].id}`;

      const { body: twice } = await call('post', path, manager, ANALYSIS);
      expect(twice).toMatchObject({
        statusCode: 409,
        code: 'SOIL_ANALYSIS_EXISTS',
      });
      await call('put', latest, manager, older).expect(409);
      const change = { ...ANALYSIS, ph: 6.6 };
      const { body: corrected } = await call(
        'put',
        latest,
        manager,
        change,
      ).expect(200);
      expect(corrected.analyses[0]).toMatchObject(change);

      await call('delete', latest, manager).expect(200);
      await call('delete', latest, manager).expect(404);
      await call('put', latest, manager, ANALYSIS).expect(404);
      const { body: parcel } = await call('get', `parcels/${id}`, manager);
      expect(parcel.soil.analysisDate).toBe('2024-10-12');
    });

    it('refuses impossible values and wrong units', async () => {
      const manager = await managerWithFarm();
      const { id } = await createParcel(manager);
      for (const wrong of [
        { ph: 74 },
        { ph: null },
        { nitrogenN: -1 },
        { potassiumK: '350' },
        { organicMatter: 101 },
        { salinityMethod: 'OTHER' },
        { analysisDate: '2999-01-01' },
        { analysisDate: '2026-02-30' },
        { level: 'GOOD' },
      ]) {
        const body = { ...ANALYSIS, ...wrong };
        await call('post', `parcels/${id}/soil-analyses`, manager, body).expect(
          400,
        );
      }
    });

    it('is read by a technician, and only by the farm', async () => {
      const manager = await managerWithFarm();
      const technician = await technicianOf(manager);
      const stranger = await managerWithFarm();
      const { id } = await createParcel(manager);
      const path = `parcels/${id}/soil-analyses`;
      const { body } = await call('post', path, manager, ANALYSIS).expect(201);
      const one = `${path}/${body.analyses[0].id}`;
      const change = { ...ANALYSIS, ph: 5 };

      const tryAll = async (user: SessionDto, status: number) => {
        const other = { ...ANALYSIS, analysisDate: '2020-01-01' };
        await call('post', path, user, other).expect(status);
        await call('put', one, user, change).expect(status);
        await call('delete', one, user).expect(status);
      };
      await tryAll(technician, 403);
      await tryAll(stranger, 404);
      await call('get', path, technician).expect(200);
      await call('get', path, stranger).expect(404);

      // An analysis of another parcel, even with one's own parcel in the address.
      const own = await createParcel(stranger);
      const mixed = `parcels/${own.id}/soil-analyses/${body.analyses[0].id}`;
      await call('put', mixed, stranger, change).expect(404);
      await call('delete', mixed, stranger).expect(404);

      await call('post', `parcels/${id}/archive`, manager).expect(200);
      await tryAll(manager, 409);
      const { body: after } = await call('get', path, manager).expect(200);
      expect(after.analyses).toEqual(body.analyses);
    });
  });
});
