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
import type { BuildingDto } from '../src/livestock/building.dto.js';
import type { HerdDetailDto } from '../src/livestock/herd.dto.js';
import { verifyEmail } from './database/verify-email.js';

const BUILDING = {
  name: 'Poulailler du puits',
  type: 'POULTRY_HOUSE',
  longitude: -9.235,
  latitude: 32.301,
  capacity: 500,
};
const HENS = {
  name: 'Pondeuses 2026',
  species: 'POULTRY',
  tracking: 'BATCH',
  entry: { type: 'PURCHASE', date: '2026-10-01', quantity: 400 },
};
const COWS = { name: 'Laitières', species: 'CATTLE', tracking: 'INDIVIDUAL' };
const COW = {
  tagNumber: 'MA 0412',
  sex: 'FEMALE',
  birthDate: '2023-02-10',
  entryType: 'INITIAL',
  entryDate: '2026-09-01',
};

describe('Livestock', () => {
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
        email: `livestock-user${++counter}@ardi.test`,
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

  async function createBuilding(
    manager: SessionDto,
    values: object = {},
  ): Promise<BuildingDto> {
    const { body } = await call('post', 'buildings', manager, {
      ...BUILDING,
      ...values,
    }).expect(201);
    return body as BuildingDto;
  }

  async function createHerd(
    manager: SessionDto,
    values: object,
  ): Promise<HerdDetailDto> {
    const { body } = await call('post', 'herds', manager, values).expect(201);
    return body as HerdDetailDto;
  }

  async function addAnimal(
    manager: SessionDto,
    herdId: string,
    values: object = {},
  ) {
    const tagNumber = `MA ${++counter}`;
    const { body } = await call('post', `herds/${herdId}/animals`, manager, {
      ...COW,
      tagNumber,
      ...values,
    }).expect(201);
    const herd = body as HerdDetailDto;
    return herd.animals.find((animal) => animal.tagNumber === tagNumber)!;
  }

  async function createParcel(manager: SessionDto, name: string) {
    const { body } = await call('post', 'parcels', manager, {
      name,
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [-9.236, 32.3],
            [-9.234, 32.3],
            [-9.234, 32.3018],
            [-9.236, 32.3],
          ],
        ],
      },
      soilType: 'HAMRI',
      irrigationSystem: 'RAINFED',
    }).expect(201);
    return body as { id: string };
  }

  describe('buildings', () => {
    it('count the animals of their herds, even above their capacity', async () => {
      const manager = await managerWithFarm();
      const building = await createBuilding(manager);
      expect(building).toEqual({
        ...BUILDING,
        id: expect.any(String),
        headcount: 0,
      });
      const buildingId = building.id;
      await createHerd(manager, { ...HENS, buildingId });
      await createHerd(manager, { ...HENS, name: 'Poulets', buildingId });
      const { body } = await call('get', 'buildings', manager).expect(200);
      expect(body).toEqual([{ ...BUILDING, id: building.id, headcount: 800 }]);
    });

    it('move and change, but keep a real position and a capacity', async () => {
      const manager = await managerWithFarm();
      const { id } = await createBuilding(manager);
      const { body } = await call('patch', `buildings/${id}`, manager, {
        latitude: 32.31,
      }).expect(200);
      expect(body).toMatchObject({ latitude: 32.31, name: BUILDING.name });
      for (const [field, value] of [
        ['capacity', 0],
        ['capacity', 1.5],
        ['latitude', 95],
        ['type', 'TOWER'],
        ['name', null],
      ] as const) {
        const { body } = await call('patch', `buildings/${id}`, manager, {
          [field]: value,
        }).expect(400);
        expect(body.fields[0].field).toBe(field);
      }
    });

    it('are removed once their animals are gone', async () => {
      const manager = await managerWithFarm();
      const { id } = await createBuilding(manager);
      const herd = await createHerd(manager, { ...HENS, buildingId: id });
      const { body } = await call('delete', `buildings/${id}`, manager).expect(
        409,
      );
      expect(body.code).toBe('BUILDING_IN_USE');
      await call('post', `herds/${herd.id}/movements`, manager, {
        type: 'SALE',
        date: '2026-12-01',
        quantity: 400,
      }).expect(201);
      await call('delete', `buildings/${id}`, manager).expect(204);
      const after = await call('get', `herds/${herd.id}`, manager).expect(200);
      expect(after.body).toMatchObject({ buildingId: null, headcount: 0 });
    });
  });

  describe('batches', () => {
    it('always calculate their headcount from the movements', async () => {
      const manager = await managerWithFarm();
      const hens = await createHerd(manager, {
        ...HENS,
        breed: ' Isa  Brown ',
      });
      expect(hens).toMatchObject({
        breed: 'Isa Brown',
        origin: null,
        headcount: 400,
        arrivalDate: '2026-10-01',
        grazing: null,
        animals: [],
      });
      const path = `herds/${hens.id}/movements`;
      const { body } = await call('post', path, manager, {
        type: 'DEATH',
        date: '2026-10-05',
        quantity: 6,
        notes: 'Coup de chaleur',
      }).expect(201);
      expect(body.headcount).toBe(394);
      expect(body.movements[0]).toMatchObject({
        type: 'DEATH',
        quantity: 6,
        notes: 'Coup de chaleur',
      });
      const undone = await call(
        'delete',
        `${path}/${body.movements[0].id}`,
        manager,
      ).expect(200);
      expect(undone.body.headcount).toBe(400);
    });

    it('never go below zero, on any day', async () => {
      const manager = await managerWithFarm();
      const { id, movements } = await createHerd(manager, HENS);
      const path = `herds/${id}/movements`;
      const move = (type: string, date: string, quantity: number) =>
        call('post', path, manager, { type, date, quantity });

      const early = await move('SALE', '2026-09-30', 1).expect(409);
      expect(early.body.code).toBe('NOT_ENOUGH_ANIMALS');
      await move('SALE', '2026-10-02', 300).expect(201);
      await move('SLAUGHTER', '2026-10-03', 101).expect(409);
      // Taking back the arrival would leave a sale of animals that never came.
      await call('delete', `${path}/${movements[0].id}`, manager).expect(409);
      const { body } = await call('get', `herds/${id}`, manager).expect(200);
      expect(body.headcount).toBe(100);
    });

    it('accept only one of two sales of the same animals', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, HENS);
      const sell = () =>
        call('post', `herds/${id}/movements`, manager, {
          type: 'SALE',
          date: '2026-12-01',
          quantity: 300,
        });
      const answers = await Promise.all([sell(), sell()]);
      expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
      expect(answers.filter(({ status }) => status === 409)).toHaveLength(1);
    });

    it('transfer animals to a similar herd, on both sides at once', async () => {
      const manager = await managerWithFarm();
      const from = await createHerd(manager, HENS);
      const to = await createHerd(manager, { ...HENS, name: 'Réforme' });
      const cows = await createHerd(manager, COWS);
      const path = `herds/${from.id}/movements`;
      const move = {
        type: 'TRANSFER',
        date: '2026-11-01',
        quantity: 50,
        toHerdId: to.id,
      };
      const { body } = await call('post', path, manager, move).expect(201);
      expect(body.headcount).toBe(350);
      expect(body.movements[0]).toMatchObject({
        type: 'TRANSFER_OUT',
        otherHerd: 'Réforme',
      });
      const arrival = await call('get', `herds/${to.id}`, manager).expect(200);
      expect(arrival.body.headcount).toBe(450);
      expect(arrival.body.movements[0].otherHerd).toBe(HENS.name);

      for (const toHerdId of [cows.id, from.id, undefined]) {
        const { body } = await call('post', path, manager, {
          ...move,
          toHerdId,
        }).expect(400);
        expect(body.fields[0].field).toBe('toHerdId');
      }
      const kept = await call('delete', `herds/${to.id}`, manager).expect(409);
      expect(kept.body.code).toBe('HERD_IN_USE');

      // Both sides are taken back, from either of them.
      await call(
        'delete',
        `herds/${to.id}/movements/${arrival.body.movements[0].id}`,
        manager,
      ).expect(200);
      const { body: herds } = await call('get', 'herds', manager).expect(200);
      expect(herds.map(({ headcount }: HerdDetailDto) => headcount)).toEqual([
        0, 400, 400,
      ]);
      await call('delete', `herds/${to.id}`, manager).expect(204);
    });

    it('refuse what does not suit the species or the way to count', async () => {
      const manager = await managerWithFarm();
      const refuse = async (values: object, field: string) => {
        const { body } = await call('post', 'herds', manager, values).expect(
          400,
        );
        expect(body.fields[0].field).toBe(field);
      };
      await refuse({ ...COWS, tracking: 'BATCH' }, 'tracking');
      await refuse({ ...HENS, tracking: 'INDIVIDUAL' }, 'tracking');
      await refuse({ ...COWS, entry: HENS.entry }, 'entry');
      await refuse({ ...HENS, species: 'DRAGON' }, 'species');
      const { id } = await createHerd(manager, HENS);
      const { body } = await call('post', `herds/${id}/animals`, manager, COW);
      expect(body.code).toBe('HERD_IS_BATCH');
      await call('post', `herds/${id}/movements`, manager, {
        type: 'SALE',
        date: '2026-12-01',
      }).expect(400);
    });
  });

  describe('animals', () => {
    it('have a tag number of their own, and count one by one', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, COWS);
      const path = `herds/${id}/animals`;
      const { body } = await call('post', path, manager, {
        ...COW,
        tagNumber: ' ma  0412 ',
        name: 'Yasmine',
      }).expect(201);
      expect(body).toMatchObject({ headcount: 1, arrivalDate: '2026-09-01' });
      expect(body.animals).toEqual([
        {
          id: expect.any(String),
          tagNumber: 'MA 0412',
          nationalId: null,
          photoAt: null,
          name: 'Yasmine',
          breed: null,
          sex: 'FEMALE',
          birthDate: '2023-02-10',
          motherId: null,
          motherTag: null,
          status: 'ACTIVE',
        },
      ]);
      const again = await call('post', path, manager, COW).expect(409);
      expect(again.body.code).toBe('TAG_TAKEN');
      // The same number is free in another farm.
      const other = await managerWithFarm();
      const herd = await createHerd(other, COWS);
      await call('post', `herds/${herd.id}/animals`, other, COW).expect(201);
    });

    it('are born from an older female of the same species', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, COWS);
      const mother = await addAnimal(manager, id);
      const bull = await addAnimal(manager, id, { sex: 'MALE' });
      const calf = {
        entryType: 'BIRTH',
        entryDate: undefined,
        birthDate: '2026-11-20',
        motherId: mother.id,
      };
      const born = await addAnimal(manager, id, calf);
      expect(born).toMatchObject({ motherTag: mother.tagNumber });
      const { body } = await call('get', `herds/${id}`, manager).expect(200);
      expect(body.movements[0]).toMatchObject({
        type: 'BIRTH',
        date: '2026-11-20',
      });

      const path = `herds/${id}/animals`;
      for (const [values, field] of [
        [{ motherId: bull.id }, 'motherId'],
        [{ birthDate: '2020-01-01' }, 'motherId'],
        [{ birthDate: undefined }, 'birthDate'],
      ] as const) {
        const { body } = await call('post', path, manager, {
          ...COW,
          ...calf,
          tagNumber: 'MA 9999',
          ...values,
        }).expect(400);
        expect(body.fields[0].field).toBe(field);
      }
      const { body: male } = await call(
        'put',
        `${path}/${mother.id}`,
        manager,
        { tagNumber: mother.tagNumber, sex: 'MALE' },
      ).expect(400);
      expect(male.fields[0].field).toBe('sex');
    });

    it('are corrected, and a birth follows its date', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, COWS);
      const calf = await addAnimal(manager, id, {
        entryType: 'BIRTH',
        entryDate: undefined,
        birthDate: '2026-11-20',
      });
      const path = `herds/${id}/animals/${calf.id}`;
      const values = { tagNumber: calf.tagNumber, sex: 'MALE' };
      const { body } = await call('put', path, manager, {
        ...values,
        birthDate: '2026-11-18',
      }).expect(200);
      expect(body.movements[0].date).toBe('2026-11-18');
      await call('put', path, manager, values).expect(400);
    });

    it('leave for good, unless it was a mistake', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, COWS);
      const [one, two] = [
        await addAnimal(manager, id),
        await addAnimal(manager, id),
      ];
      const path = `herds/${id}/movements`;
      const sell = {
        type: 'SALE',
        date: '2026-12-01',
        animalIds: [one.id, two.id],
      };
      await call('post', path, manager, {
        ...sell,
        date: '2026-08-01',
      }).expect(400);
      const { body } = await call('post', path, manager, sell).expect(201);
      expect(body.headcount).toBe(0);
      expect(
        body.animals.map(({ status }: { status: string }) => status),
      ).toEqual(['SALE', 'SALE']);
      const twice = await call('post', path, manager, sell).expect(409);
      expect(twice.body.code).toBe('ANIMAL_GONE');

      const movements = body.movements as HerdDetailDto['movements'];
      const ofOne = movements.filter(({ animalId }) => animalId === one.id);
      const [sale, arrival] = ofOne;
      const locked = await call(
        'delete',
        `${path}/${arrival.id}`,
        manager,
      ).expect(409);
      expect(locked.body.code).toBe('MOVEMENT_LOCKED');
      const back = await call('delete', `${path}/${sale.id}`, manager).expect(
        200,
      );
      expect(back.body.headcount).toBe(1);
    });

    it('change herd with their tag number, and come back', async () => {
      const manager = await managerWithFarm();
      const from = await createHerd(manager, COWS);
      const to = await createHerd(manager, { ...COWS, name: 'Taries' });
      const { id } = await addAnimal(manager, from.id);
      const { body } = await call(
        'post',
        `herds/${from.id}/movements`,
        manager,
        {
          type: 'TRANSFER',
          date: '2026-12-01',
          animalIds: [id],
          toHerdId: to.id,
        },
      ).expect(201);
      expect(body).toMatchObject({ headcount: 0, animals: [] });
      const there = await call('get', `herds/${to.id}`, manager).expect(200);
      expect(there.body).toMatchObject({ headcount: 1, animals: [{ id }] });
      await call(
        'delete',
        `herds/${from.id}/movements/${body.movements[0].id}`,
        manager,
      ).expect(200);
      const back = await call('get', `herds/${from.id}`, manager).expect(200);
      expect(back.body).toMatchObject({ headcount: 1, animals: [{ id }] });
    });

    it('are removed with their movements when added by mistake', async () => {
      const manager = await managerWithFarm();
      const { id } = await createHerd(manager, COWS);
      const animal = await addAnimal(manager, id);
      const { body } = await call(
        'delete',
        `herds/${id}/animals/${animal.id}`,
        manager,
      ).expect(200);
      expect(body).toMatchObject({ headcount: 0, movements: [] });
    });
  });

  it('have a photo, that the whole team can see and replace', async () => {
    const manager = await managerWithFarm();
    const technician = await technicianOf(manager);
    const { id } = await createHerd(manager, COWS);
    const animal = await addAnimal(manager, id);
    expect(animal.photoAt).toBeNull();
    const path = `herds/${id}/animals/${animal.id}/photo`;
    await call('get', path, manager).expect(404);

    const jpeg = (size: number) =>
      Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(size, 7)]);
    const send = (photo: Buffer, person = technician) =>
      call('put', path, person).type('image/jpeg').send(photo);
    const { body } = await send(jpeg(300_000)).expect(200);
    expect(body.animals[0].photoAt).not.toBeNull();
    await send(jpeg(10), manager).expect(200);
    const answer = await call('get', path, technician).expect(200);
    expect(answer.headers['content-type']).toBe('image/jpeg');
    expect(answer.body).toEqual(jpeg(10));

    await send(Buffer.from('<svg/>')).expect(400);
    await call('put', path, manager, { photo: 'x' }).expect(400);
    await send(jpeg(1024 * 1024)).expect(413);

    await call('delete', path, technician).expect(403);
    await call('delete', path, manager).expect(200);
    await call('get', path, manager).expect(404);
  });

  it('graze on one parcel at a time', async () => {
    const manager = await managerWithFarm();
    const { id } = await createHerd(manager, {
      ...HENS,
      species: 'SHEEP',
      name: 'Sardi',
    });
    const north = await createParcel(manager, 'Nord');
    const south = await createParcel(manager, 'Sud');
    const path = `herds/${id}/grazings`;
    const lead = (parcelId: string, startDate: string) =>
      call('post', path, manager, { parcelId, startDate });

    await lead(north.id, '2026-11-01').expect(201);
    await lead(north.id, '2026-11-05').expect(400);
    await lead(south.id, '2026-10-30').expect(400);
    const { body } = await lead(south.id, '2026-11-10').expect(201);
    expect(body.grazing).toMatchObject({
      parcelId: south.id,
      startDate: '2026-11-10',
      endDate: null,
    });
    expect(body.grazings[1]).toMatchObject({
      parcelId: north.id,
      endDate: '2026-11-10',
    });
    const current = `${path}/${body.grazing.id}`;
    await call('patch', current, manager, { endDate: '2026-11-09' }).expect(
      400,
    );
    const home = await call('patch', current, manager, {
      endDate: '2026-11-20',
    }).expect(200);
    expect(home.body.grazing).toBeNull();
    await call('patch', current, manager, { endDate: '2026-11-21' }).expect(
      404,
    );
    const removed = await call('delete', current, manager).expect(200);
    expect(removed.body.grazings).toHaveLength(1);

    await call('post', `parcels/${south.id}/archive`, manager).expect(200);
    await lead(south.id, '2026-12-01').expect(409);
  });

  it('is followed by a technician, who does not buy or sell', async () => {
    const manager = await managerWithFarm();
    const technician = await technicianOf(manager);
    const { id } = await createHerd(manager, HENS);
    const cows = await createHerd(manager, COWS);
    await call('get', 'buildings', technician).expect(200);
    await call('post', 'buildings', technician, BUILDING).expect(403);
    await call('post', 'herds', technician, HENS).expect(403);
    const record = (type: string) =>
      call('post', `herds/${id}/movements`, technician, {
        type,
        date: '2026-12-01',
        quantity: 2,
      });
    const { body } = await record('DEATH').expect(201);
    await record('SALE').expect(403);
    const undo = `herds/${id}/movements/${body.movements[0].id}`;
    await call('delete', undo, technician).expect(403);
    const add = (values: object) =>
      call('post', `herds/${cows.id}/animals`, technician, {
        ...COW,
        ...values,
      });
    await add({ entryType: 'PURCHASE' }).expect(403);
    await add({ entryType: 'BIRTH' }).expect(201);
  });

  it('keeps what the animals were bought and sold for, for the manager only', async () => {
    const manager = await managerWithFarm();
    const technician = await technicianOf(manager);
    const cows = await createHerd(manager, COWS);
    const bought = { entryType: 'PURCHASE', amount: 14000.5 };
    const first = await addAnimal(manager, cows.id, bought);
    const second = await addAnimal(manager, cows.id);
    const path = `herds/${cows.id}/movements`;
    const sale = {
      type: 'SALE',
      date: '2026-12-01',
      animalIds: [first.id, second.id],
    };
    const { body } = await call('post', path, manager, {
      ...sale,
      amount: 100.01,
    }).expect(201);
    const { movements } = body as HerdDetailDto;
    const sales = movements.filter(({ type }) => type === 'SALE');
    expect(sales.map(({ amount }) => amount).toSorted()).toEqual([50, 50.01]);
    const purchase = movements.find(({ type }) => type === 'PURCHASE')!;
    expect(purchase.amount).toBe(14000.5);

    // Known later, then corrected.
    const price = (id: string, amount: number | null, user = manager) =>
      call('patch', `${path}/${id}`, user, { amount });
    await price(sales[0].id, 8000).expect(200);
    const { body: cleared } = await price(sales[0].id, null).expect(200);
    expect(
      (cleared as HerdDetailDto).movements.find(({ id }) => id === sales[0].id),
    ).toMatchObject({ amount: null, quantity: 1 });
    await price(sales[0].id, -1).expect(400);
    await price(sales[0].id, 1, technician).expect(403);
    await price(sales[0].id, 1, await managerWithFarm()).expect(404);

    const { body: seen } = await call(
      'get',
      `herds/${cows.id}`,
      technician,
    ).expect(200);
    expect(
      (seen as HerdDetailDto).movements.map(({ amount }) => amount),
    ).toEqual(movements.map(() => null));

    // A birth and a death have no price, even written by the manager.
    const hens = await createHerd(manager, HENS);
    const { body: refused } = await call(
      'post',
      `herds/${hens.id}/movements`,
      manager,
      { type: 'DEATH', date: '2026-12-01', quantity: 1, amount: 5 },
    ).expect(400);
    expect(refused.fields[0].field).toBe('amount');
    await call('post', 'herds', manager, {
      ...HENS,
      entry: { ...HENS.entry, type: 'INITIAL', amount: 5 },
    }).expect(400);
  });

  it('stays out of reach of another farm', async () => {
    const manager = await managerWithFarm();
    const other = await managerWithFarm();
    const building = await createBuilding(manager);
    const herd = await createHerd(manager, HENS);
    const cows = await createHerd(manager, COWS);
    const cow = await addAnimal(manager, cows.id);
    const parcel = await createParcel(manager, 'Nord');
    const own = await createHerd(other, HENS);
    const ownCows = await createHerd(other, COWS);

    expect((await call('get', 'buildings', other)).body).toEqual([]);
    expect((await call('get', 'herds', other)).body).toHaveLength(2);
    await call('patch', `buildings/${building.id}`, other, {}).expect(404);
    await call('delete', `buildings/${building.id}`, other).expect(404);
    await call('get', `herds/${herd.id}`, other).expect(404);
    await call('delete', `herds/${herd.id}`, other).expect(404);
    await call('delete', `herds/${cows.id}/animals/${cow.id}`, other).expect(
      404,
    );
    const buildingId = building.id;
    await call('patch', `herds/${own.id}`, other, { buildingId }).expect(404);
    await call('post', `herds/${own.id}/grazings`, other, {
      parcelId: parcel.id,
      startDate: '2026-12-01',
    }).expect(404);
    await call('post', `herds/${own.id}/movements`, other, {
      type: 'TRANSFER',
      date: '2026-12-01',
      quantity: 1,
      toHerdId: herd.id,
    }).expect(400);
    await call('post', `herds/${ownCows.id}/movements`, other, {
      type: 'DEATH',
      date: '2026-12-01',
      animalIds: [cow.id],
    }).expect(400);
    await call('post', `herds/${ownCows.id}/animals`, other, {
      ...COW,
      motherId: cow.id,
    }).expect(400);
  });
});
