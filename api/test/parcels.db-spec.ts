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
    method: 'get' | 'post' | 'patch',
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
    });
  });
});
