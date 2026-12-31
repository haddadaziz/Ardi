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
import { MailService } from '../src/mail/mail.service.js';
import { today, toDay } from '../src/parcels/season.js';
import { verifyEmail } from './database/verify-email.js';

const daysAgo = (days: number) =>
  toDay(new Date(Date.parse(today()) - days * 86_400_000));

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
const CROP = { code: 'TOMATO', sowingDate: daysAgo(120) };
const PAST_SEASON = {
  code: 'LENTIL',
  sowingDate: daysAgo(900),
  endDate: daysAgo(700),
};
const ANALYSIS = {
  analysisDate: daysAgo(60),
  ph: 7.4,
  nitrogenN: 14,
  phosphorusP: 40,
  potassiumK: 350,
  organicMatter: 2.5,
  salinityEC: 1.8,
  salinityMethod: 'SATURATED_PASTE',
};
const DISEASE = { name: 'Boiterie', severity: 'LOW', observedOn: daysAgo(5) };
const ISSUE = { ...DISEASE, kind: 'DISEASE' };
const LOT = { harvestDate: daysAgo(1), quantityKg: 500, qualityGrade: 'A' };
const EGGS = {
  firstDay: daysAgo(3),
  lastDay: daysAgo(2),
  quantity: 60,
  qualityGrade: 'A',
};
const BUILDING = {
  name: 'Étable',
  type: 'COWSHED',
  longitude: -9.23,
  latitude: 32.3,
  capacity: 50,
};

/** Only the first bytes are read. */
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * Two farms with one of everything. A manager tries every address of the API with what
 * belongs to the other farm. The addresses come from the documentation of the API: a new
 * one that is not listed here makes a test fail.
 */
describe('Isolation between farms', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;
  /** What belongs to someone else, and must neither be seen nor change. */
  let theirs: Farm;
  let mine: Farm;
  let routes: string[];

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(MailService)
      .useValue({ send: () => Promise.resolve() })
      .compile();
    app = module.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
    // The weather is asked to nobody.
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    [theirs, mine] = [await createFarm(), await createFarm()];

    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    routes = Object.entries(body.paths as Record<string, object>).flatMap(
      ([path, methods]) =>
        Object.keys(methods).map(
          (method) => `${method} ${path.replace('/api/', '')}`,
        ),
    );
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await app.close();
  });

  const call = (
    method: Method,
    path: string,
    { accessToken }: SessionDto,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .type(Buffer.isBuffer(body) ? 'image/jpeg' : 'json')
      .send(body);

  async function register(role: 'MANAGER' | 'TECHNICIAN'): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Salma Idrissi',
        email: `isolation${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  async function createFarm() {
    const manager = await register('MANAGER');
    const technician = await register('TECHNICIAN');
    await verifyEmail(app, manager);
    await verifyEmail(app, technician);
    const add = async (path: string, values: object) => {
      const { body, status } = await call('post', path, manager, values);
      // The body tells what is wrong in this file.
      expect([path, status, body]).toEqual([path, 201, body]);
      return body as Record<string, any>;
    };
    const farm = await add('farms', {
      name: 'Domaine Idrissi',
      region: 'MARRAKECH_SAFI',
      type: 'INDIVIDUAL',
    });
    const joined = await add('invitations', { email: technician.user.email });
    await call('post', `invitations/${joined.id}/accept`, technician).expect(
      204,
    );
    const invitation = await add('invitations', {
      email: `isolation${++counter}@ardi.test`,
    });

    const parcel = await add('parcels', {
      name: 'Bir Nord',
      polygon: POLYGON,
      soilType: 'HAMRI',
      irrigationSystem: 'DRIP',
      crop: CROP,
    });
    const inParcel = `parcels/${parcel.id}`;
    const { seasons } = await add(`${inParcel}/seasons`, PAST_SEASON);
    const { analyses } = await add(`${inParcel}/soil-analyses`, ANALYSIS);
    const issues = await add(`${inParcel}/issues`, ISSUE);
    const lot = await add(`${inParcel}/harvests`, LOT);

    const item = (name: string, category: string) =>
      add('stock/items', {
        name,
        category,
        unit: 'KG',
        lowStockThreshold: 0,
        entry: { quantity: 1000, unitCost: 4, date: daysAgo(100) },
      });
    const urea = await item('Urée', 'FERTILIZER');
    const feed = await item('Aliment', 'FEED');
    const medicine = await item('Antibiotique', 'VETERINARY');

    const building = await add('buildings', BUILDING);
    const batch = {
      species: 'POULTRY',
      tracking: 'BATCH',
      entry: { type: 'PURCHASE', date: daysAgo(90), quantity: 100 },
    };
    const hens = await add('herds', { ...batch, name: 'Pondeuses' });
    const cows = await add('herds', {
      name: 'Laitières',
      species: 'CATTLE',
      tracking: 'INDIVIDUAL',
    });
    const inCows = `herds/${cows.id}`;
    const { animals } = await add(`${inCows}/animals`, {
      tagNumber: 'MA 01',
      sex: 'FEMALE',
      entryType: 'PURCHASE',
      entryDate: daysAgo(400),
    });
    const cow = animals[0].id as string;
    await call('put', `${inCows}/animals/${cow}/photo`, manager, PHOTO).expect(
      200,
    );
    const { grazing } = await add(`${inCows}/grazings`, {
      parcelId: parcel.id,
      startDate: daysAgo(10),
    });
    const { diseases } = await add(`${inCows}/diseases`, {
      ...DISEASE,
      animalId: cow,
    });
    const breedings = await add(`${inCows}/breedings`, {
      animalId: cow,
      type: 'MATING',
      date: daysAgo(200),
    });
    const { weighings } = await add(`${inCows}/weighings`, {
      date: daysAgo(5),
      animals: [{ animalId: cow, weightKg: 400 }],
    });
    for (const day of [1, 2, 3]) {
      await call(
        'put',
        `herds/${hens.id}/productions/${daysAgo(day)}`,
        manager,
        { quantity: 80 },
      ).expect(200);
    }
    await call('put', `herds/${hens.id}/ration`, manager, {
      lines: [{ itemId: feed.id, quantityPerDay: 10 }],
    }).expect(200);
    const eggs = await add(`herds/${hens.id}/lots`, EGGS);

    const plan = {
      title: 'Urée au tallage',
      type: 'FERTILIZATION',
      parcelId: parcel.id as string,
      assignedToId: technician.user.id,
      scheduledDate: daysAgo(0),
      inputs: [{ itemId: urea.id as string, quantity: 40 }],
      labor: { quantity: 2, unit: 'DAY', unitCost: 120 },
    };
    const task = await add('tasks', plan);
    const { movements: animalMovements } = (
      await call('get', `herds/${hens.id}`, manager)
    ).body;
    return {
      manager,
      technician,
      plan,
      farm: farm.id as string,
      member: technician.user.id,
      invitation: invitation.id as string,
      parcel: parcel.id as string,
      season: seasons[1].id as string,
      analysis: analyses[0].id as string,
      issue: issues[0].id as string,
      lot: lot.id as string,
      urea: urea.id as string,
      stockMovement: urea.movements[0].id as string,
      feed: feed.id as string,
      medicine: medicine.id as string,
      building: building.id as string,
      hens: hens.id as string,
      herdMovement: animalMovements[0].id as string,
      cows: cows.id as string,
      cow,
      grazing: grazing.id as string,
      disease: diseases[0].id as string,
      breeding: breedings[0].id as string,
      weighing: weighings[0].id as string,
      eggs: eggs.id as string,
      task: task.id as string,
      day: daysAgo(1),
    };
  }

  type Farm = Awaited<ReturnType<typeof createFarm>>;
  type Id = Exclude<keyof Farm, 'manager' | 'technician' | 'plan'>;
  /** What fills each parameter of the address, from the first to the last, and the body. */
  type Attempt = [ids: Id[], body?: (own: Farm) => object];

  /** In an order that also works with one's own farm: what is removed comes last. */
  const attempts: Record<string, Attempt> = {
    'get parcels/{id}': [['parcel']],
    'patch parcels/{id}': [['parcel'], () => ({ name: 'Volée' })],
    'get parcels/{parcelId}/next-crops': [['parcel']],
    'put parcels/{parcelId}/seasons/{id}': [
      ['parcel', 'season'],
      () => PAST_SEASON,
    ],
    'get parcels/{parcelId}/soil-analyses': [['parcel']],
    'post parcels/{parcelId}/soil-analyses': [
      ['parcel'],
      () => ({ ...ANALYSIS, analysisDate: daysAgo(30) }),
    ],
    'put parcels/{parcelId}/soil-analyses/{id}': [
      ['parcel', 'analysis'],
      () => ({ ...ANALYSIS, ph: 6 }),
    ],
    'get parcels/{parcelId}/issues': [['parcel']],
    'post parcels/{parcelId}/issues': [['parcel'], () => ISSUE],
    'put parcels/{parcelId}/issues/{id}': [['parcel', 'issue'], () => ISSUE],
    'post parcels/{parcelId}/harvests': [['parcel'], () => LOT],
    'get harvests/{id}': [['lot']],
    'put harvests/{id}': [['lot'], () => LOT],
    'post harvests/{id}/stock': [
      ['lot'],
      ({ feed }) => ({ itemId: feed, date: daysAgo(0), quantityKg: 10 }),
    ],
    'post herds/{herdId}/manure': [
      ['cows'],
      ({ urea }) => ({ itemId: urea, date: daysAgo(0), quantity: 10 }),
    ],

    'get stock/items/{id}': [['urea']],
    'patch stock/items/{id}': [['urea'], () => ({ name: 'Volée' })],
    'post stock/items/{id}/movements': [
      ['feed'],
      () => ({ reason: 'USE', date: daysAgo(0), quantity: 1 }),
    ],

    'get tasks/{id}': [['task']],
    'put tasks/{id}': [['task'], ({ plan }) => plan],
    'patch tasks/{id}/labor-price': [['task'], () => ({ unitCost: 90 })],
    'post tasks/{id}/start': [['task']],
    'post tasks/{id}/complete': [
      ['task'],
      ({ plan }) => ({ completedOn: daysAgo(0), inputs: plan.inputs }),
    ],
    'post tasks/{id}/reopen': [['task']],
    'post tasks/{id}/cancel': [['task']],

    'patch buildings/{id}': [['building'], () => ({ name: 'Volée' })],
    'get herds/{id}': [['cows']],
    'patch herds/{id}': [['cows'], () => ({ name: 'Volées' })],
    'post herds/{herdId}/animals': [
      ['cows'],
      () => ({
        tagNumber: 'MA 02',
        sex: 'FEMALE',
        entryType: 'INITIAL',
        entryDate: daysAgo(9),
      }),
    ],
    'put herds/{herdId}/animals/{id}': [
      ['cows', 'cow'],
      () => ({ tagNumber: 'MA 09', sex: 'FEMALE' }),
    ],
    'put herds/{herdId}/animals/{id}/photo': [['cows', 'cow'], () => PHOTO],
    'get herds/{herdId}/animals/{id}/photo': [['cows', 'cow']],
    'post herds/{herdId}/movements': [
      ['hens'],
      () => ({ type: 'DEATH', date: daysAgo(0), quantity: 1 }),
    ],
    'patch herds/{herdId}/movements/{id}': [
      ['hens', 'herdMovement'],
      () => ({ amount: 10 }),
    ],
    'patch herds/{herdId}/grazings/{id}': [
      ['cows', 'grazing'],
      () => ({ endDate: daysAgo(4) }),
    ],
    'post herds/{herdId}/grazings': [
      ['cows'],
      ({ parcel }) => ({ parcelId: parcel, startDate: daysAgo(3) }),
    ],
    'get herds/{herdId}/health': [['cows']],
    'post herds/{herdId}/diseases': [['cows'], () => DISEASE],
    'put herds/{herdId}/diseases/{id}': [['cows', 'disease'], () => DISEASE],
    'get herds/{herdId}/feeding': [['hens']],
    'put herds/{herdId}/ration': [
      ['hens'],
      ({ feed }) => ({ lines: [{ itemId: feed, quantityPerDay: 5 }] }),
    ],
    'get herds/{herdId}/productions': [['hens']],
    'put herds/{herdId}/productions/{date}': [
      ['hens', 'day'],
      () => ({ quantity: 70 }),
    ],
    'get herds/{herdId}/weighings': [['cows']],
    'post herds/{herdId}/weighings': [
      ['cows'],
      ({ cow }) => ({
        date: daysAgo(1),
        animals: [{ animalId: cow, weightKg: 402 }],
      }),
    ],
    'get herds/{herdId}/breedings': [['cows']],
    'post herds/{herdId}/breedings/{id}/failure': [
      ['cows', 'breeding'],
      () => ({ date: daysAgo(100) }),
    ],
    'post herds/{herdId}/breedings/{id}/reopen': [['cows', 'breeding']],
    'post herds/{herdId}/breedings/{id}/births': [
      ['cows', 'breeding'],
      () => ({
        date: daysAgo(0),
        young: [{ tagNumber: 'MA 10', sex: 'MALE' }],
      }),
    ],
    'post herds/{herdId}/breedings': [
      ['cows'],
      ({ cow }) => ({ animalId: cow, type: 'MATING', date: daysAgo(0) }),
    ],
    'post herds/{herdId}/lots': [['hens'], () => EGGS],
    'get animal-lots/{id}': [['eggs']],
    'put animal-lots/{id}': [['eggs'], () => EGGS],

    'delete animal-lots/{id}': [['eggs']],
    'delete harvests/{id}': [['lot']],
    'delete herds/{herdId}/productions/{date}': [['hens', 'day']],
    'delete herds/{herdId}/weighings/{id}': [['cows', 'weighing']],
    'delete herds/{herdId}/breedings/{id}': [['cows', 'breeding']],
    'delete herds/{herdId}/diseases/{id}': [['cows', 'disease']],
    'delete herds/{herdId}/grazings/{id}': [['cows', 'grazing']],
    'delete herds/{herdId}/movements/{id}': [['hens', 'herdMovement']],
    'delete herds/{herdId}/animals/{id}/photo': [['cows', 'cow']],
    'delete herds/{herdId}/animals/{id}': [['cows', 'cow']],
    'delete herds/{id}': [['cows']],
    'delete buildings/{id}': [['building']],
    'delete tasks/{id}': [['task']],
    'delete stock/items/{id}/movements/{movementId}': [
      ['urea', 'stockMovement'],
    ],
    'delete stock/items/{id}': [['urea']],
    'post stock/items/{id}/archive': [['urea']],
    'post stock/items/{id}/restore': [['urea']],
    'delete parcels/{parcelId}/issues/{id}': [['parcel', 'issue']],
    'delete parcels/{parcelId}/soil-analyses/{id}': [['parcel', 'analysis']],
    'delete parcels/{parcelId}/seasons/{id}': [['parcel', 'season']],
    'post parcels/{parcelId}/seasons': [['parcel'], () => PAST_SEASON],
    'post parcels/{parcelId}/next-season': [
      ['parcel'],
      () => ({ endDate: daysAgo(0) }),
    ],
    'post parcels/{id}/archive': [['parcel']],
    'post parcels/{id}/restore': [['parcel']],
    'post invitations/{id}/send': [['invitation']],
    'delete invitations/{id}': [['invitation']],
    'delete farms/mine/members/{id}': [['member']],
  };

  /** Not about what a farm owns, and tested with the accounts and the lots. */
  const elsewhere = [
    'post invitations/{id}/accept',
    'post invitations/{id}/reject',
    'get public/lots/{code}',
    'get admin/farms/{id}',
  ];

  const attempt = (route: string, ids: string[], person: SessionDto) => {
    const [method, address] = route.split(' ');
    let next = 0;
    const path = address.replace(/\{\w+\}/g, () => ids[next++]);
    return call(method as Method, path, person, attempts[route]?.[1]?.(mine));
  };

  /** Everything a farm has in the database, dates of change included. */
  const readAll = async ({ farm: id }: Farm) =>
    JSON.stringify(
      await prisma.farm.findUniqueOrThrow({
        where: { id },
        include: {
          members: { orderBy: { id: 'asc' } },
          invitations: { orderBy: { id: 'asc' } },
          parcels: {
            include: {
              cropRotations: { orderBy: { id: 'asc' } },
              soilAnalyses: { orderBy: { id: 'asc' } },
              issues: { orderBy: { id: 'asc' } },
            },
          },
          inputItems: {
            include: { stockMovements: { orderBy: { id: 'asc' } } },
            orderBy: { id: 'asc' },
          },
          tasks: { include: { inputs: true, animals: true } },
          buildings: true,
          herds: {
            include: {
              animals: { include: { photo: true }, orderBy: { id: 'asc' } },
              movements: { orderBy: { id: 'asc' } },
              grazings: { orderBy: { id: 'asc' } },
              diseases: { orderBy: { id: 'asc' } },
              ration: true,
              breedings: { orderBy: { id: 'asc' } },
              outputs: { orderBy: { id: 'asc' } },
              weighings: { orderBy: { id: 'asc' } },
            },
            orderBy: { id: 'asc' },
          },
          harvestLots: true,
          animalLots: true,
        },
      }),
    );

  /** Every identifier of a farm, the day left aside. */
  const idsOf = (farm: Farm) => [
    farm.manager.user.id,
    ...Object.values(farm).filter(
      (value) => typeof value === 'string' && value !== farm.day,
    ),
  ];

  it('is checked for every address of the API', () => {
    const withIds = routes.filter((route) => route.includes('{'));
    expect(withIds.toSorted()).toEqual(
      [...Object.keys(attempts), ...elsewhere].toSorted(),
    );
  });

  it('answers 404 with what belongs to another farm, and changes nothing', async () => {
    const before = await readAll(theirs);
    const answers: Record<string, number> = {};
    for (const [route, [ids]] of Object.entries(attempts)) {
      const foreign = ids.map((id) => theirs[id]);
      answers[route] = (
        await attempt(route, foreign, mine.manager).expect(/./)
      ).status;
      // One's own parcel or herd in the address, with what is inside another one.
      if (ids.length > 1 && ids[1] !== 'day') {
        const mixed = [mine[ids[0]], foreign[1]];
        answers[`${route}, mixed`] = (
          await attempt(route, mixed, mine.manager)
        ).status;
      }
    }
    expect(
      Object.entries(answers).filter(([, status]) => status !== 404),
    ).toEqual([]);
    expect(await readAll(theirs)).toBe(before);
  });

  it('refuses to use what belongs to another farm', async () => {
    const before = await readAll(theirs);
    const own = await readAll(mine);
    const { plan, hens, cows, cow } = mine;
    const care = {
      title: 'Antibiotique',
      type: 'VET_TREATMENT',
      herdId: cows,
      assignedToId: mine.member,
      inputs: [{ itemId: mine.medicine, quantity: 1 }],
      durationDays: 1,
      dosage: '1 dose',
      withdrawal: { meatDays: 1, milkDays: 1 },
    };
    const done = { completedOn: daysAgo(0) };
    const herd = { name: 'Autres', species: 'CATTLE', tracking: 'INDIVIDUAL' };
    const heifer = { tagNumber: 'MA 20', sex: 'FEMALE' };
    // The last word is the code of the refusal, or the field refused.
    const uses: [Method, string, object, string][] = [
      [
        'post',
        'tasks',
        { ...plan, parcelId: theirs.parcel },
        'PARCEL_NOT_FOUND',
      ],
      [
        'post',
        'tasks',
        { ...plan, assignedToId: theirs.member },
        'assignedToId',
      ],
      [
        'post',
        'tasks',
        { ...plan, inputs: theirs.plan.inputs },
        'ITEM_NOT_FOUND',
      ],
      [
        'post',
        'tasks',
        { ...care, scheduledDate: daysAgo(0), herdId: theirs.cows },
        'HERD_NOT_FOUND',
      ],
      [
        'post',
        'tasks',
        { ...care, scheduledDate: daysAgo(0), animalIds: [theirs.cow] },
        'animalIds',
      ],
      [
        'put',
        `tasks/${mine.task}`,
        { ...plan, parcelId: theirs.parcel },
        'PARCEL_NOT_FOUND',
      ],
      [
        'put',
        `tasks/${mine.task}`,
        { ...plan, inputs: theirs.plan.inputs },
        'ITEM_NOT_FOUND',
      ],
      [
        'post',
        `tasks/${mine.task}/complete`,
        { ...done, inputs: theirs.plan.inputs },
        'ITEM_NOT_FOUND',
      ],
      [
        'post',
        'tasks/done',
        { ...care, ...done, herdId: theirs.cows },
        'HERD_NOT_FOUND',
      ],
      [
        'post',
        'tasks/done',
        { ...care, ...done, animalIds: [theirs.cow] },
        'animalIds',
      ],
      [
        'post',
        'tasks/done',
        {
          ...care,
          ...done,
          inputs: [{ itemId: theirs.medicine, quantity: 1 }],
        },
        'ITEM_NOT_FOUND',
      ],
      [
        'post',
        'herds',
        { ...herd, buildingId: theirs.building },
        'BUILDING_NOT_FOUND',
      ],
      [
        'patch',
        `herds/${cows}`,
        { buildingId: theirs.building },
        'BUILDING_NOT_FOUND',
      ],
      [
        'post',
        `herds/${cows}/animals`,
        {
          ...heifer,
          entryType: 'BIRTH',
          birthDate: daysAgo(1),
          motherId: theirs.cow,
        },
        'motherId',
      ],
      [
        'put',
        `herds/${cows}/animals/${cow}`,
        { ...heifer, birthDate: daysAgo(500), motherId: theirs.cow },
        'motherId',
      ],
      [
        'post',
        `herds/${hens}/movements`,
        {
          type: 'TRANSFER',
          date: daysAgo(0),
          quantity: 1,
          toHerdId: theirs.hens,
        },
        'toHerdId',
      ],
      [
        'post',
        `herds/${cows}/movements`,
        { type: 'DEATH', date: daysAgo(0), animalIds: [theirs.cow] },
        'animalIds',
      ],
      [
        'post',
        `herds/${cows}/grazings`,
        { parcelId: theirs.parcel, startDate: daysAgo(0) },
        'PARCEL_NOT_FOUND',
      ],
      [
        'post',
        `herds/${cows}/diseases`,
        { ...DISEASE, animalId: theirs.cow },
        'animalId',
      ],
      [
        'post',
        `herds/${cows}/breedings`,
        { animalId: theirs.cow, type: 'MATING', date: daysAgo(0) },
        'animalId',
      ],
      [
        'post',
        `herds/${cows}/weighings`,
        {
          date: daysAgo(0),
          animals: [{ animalId: theirs.cow, weightKg: 400 }],
        },
        'animals',
      ],
      [
        'put',
        `herds/${cows}/productions/${daysAgo(0)}`,
        { animals: [{ animalId: theirs.cow, quantity: 10 }] },
        'animals',
      ],
      [
        'put',
        `herds/${hens}/ration`,
        { lines: [{ itemId: theirs.feed, quantityPerDay: 1 }] },
        'lines',
      ],
      [
        'post',
        `harvests/${mine.lot}/stock`,
        { itemId: theirs.feed, date: daysAgo(0), quantityKg: 10 },
        'ITEM_NOT_FOUND',
      ],
      [
        'post',
        `herds/${cows}/manure`,
        { itemId: theirs.urea, date: daysAgo(0), quantity: 10 },
        'ITEM_NOT_FOUND',
      ],
    ];
    const answers: string[] = [];
    for (const [method, path, body] of uses) {
      const answer = await call(method, path, mine.manager, body);
      const fields = answer.body.fields as { field: string }[] | undefined;
      answers.push(
        fields?.map(({ field }) => field).join() ?? answer.body.code,
      );
    }
    expect(answers).toEqual(uses.map(([, , , refusal]) => refusal));
    expect(await readAll(theirs)).toBe(before);
    expect(await readAll(mine)).toBe(own);
  });

  it('shows nothing of another farm in the lists', async () => {
    const lists = [
      ...routes
        .filter((route) =>
          /^get (?!admin|public|auth|health)[^{]+$/.test(route),
        )
        .map((route) => route.replace('get ', '')),
      `tasks?parcelId=${theirs.parcel}`,
      `tasks?herdId=${theirs.cows}`,
      `harvests?parcelId=${theirs.parcel}`,
      `animal-lots?herdId=${theirs.hens}`,
    ];
    expect(lists.length).toBeGreaterThan(15);
    const leaks: string[] = [];
    for (const path of lists) {
      for (const person of [mine.manager, mine.technician]) {
        const { status, text } = await call('get', path, person);
        if (idsOf(theirs).some((id) => text.includes(id as string)))
          leaks.push(path);
        expect([path, status]).not.toEqual([path, 500]);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('keeps the supervision for the administrators, and the farms from them', async () => {
    const supervision = routes.filter((route) => route.includes(' admin/'));
    expect(supervision.length).toBeGreaterThan(3);
    for (const route of supervision) {
      for (const person of [mine.manager, mine.technician]) {
        // Not even one's own farm.
        await attempt(route, [mine.farm], person).expect(403);
      }
    }

    const admin = await register('TECHNICIAN');
    await prisma.user.update({
      where: { id: admin.user.id },
      data: { role: 'ADMIN' },
    });
    const before = await readAll(theirs);
    const statuses: [string, number][] = [];
    for (const [route, [ids]] of Object.entries(attempts)) {
      const foreign = ids.map((id) => theirs[id]);
      const { status } = await attempt(route, foreign, admin);
      statuses.push([route, status]);
    }
    expect(statuses.filter(([, status]) => status !== 403)).toEqual([]);
    expect(await readAll(theirs)).toBe(before);
  });

  /** Otherwise a wrong address in this file would answer 404 too, and prove nothing. */
  it('leaves each farm free to use the same addresses for itself', async () => {
    const refused: unknown[] = [];
    for (const [route, [ids]] of Object.entries(attempts)) {
      const { status, body } = await attempt(
        route,
        ids.map((id) => mine[id]),
        mine.manager,
      );
      if (![200, 201, 204, 409].includes(status)) {
        refused.push([route, status, body]);
      }
    }
    expect(refused).toEqual([]);
  });
});
