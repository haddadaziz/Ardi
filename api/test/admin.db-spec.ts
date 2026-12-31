import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { PAGE_SIZE } from '../src/admin/admin.service.js';
import type {
  FarmPageDto,
  SupervisedFarmDetailDto,
} from '../src/admin/admin.dto.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { UserRole } from '../src/generated/prisma/client.js';

/** The other test files fill the same database: this word finds the rows of this one. */
const WORD = 'Supervise';

describe('Supervision', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;
  let admin: SessionDto;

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
    admin = await register('TECHNICIAN');
    await prisma.user.update({
      where: { id: admin.user.id },
      data: { role: 'ADMIN' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string, { accessToken } = admin) =>
    request(app.getHttpServer())
      .get(`/api/admin/${path}`)
      .set('Authorization', `Bearer ${accessToken}`);

  async function register(role: UserRole): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: `${WORD} ${role}`,
        email: `supervise${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    return body as SessionDto;
  }

  async function createFarm(name: string, region = 'SOUSS_MASSA') {
    const manager = await register('MANAGER');
    const { body } = await request(app.getHttpServer())
      .post('/api/farms')
      .set('Authorization', `Bearer ${manager.accessToken}`)
      .send({ name, region, type: 'INDIVIDUAL' })
      .expect(201);
    const farmId = body.id as string;
    const parcel = {
      farmId,
      polygonGeoJson: {},
      soilType: 'TIRS',
      irrigationSystem: 'DRIP' as const,
    };
    await prisma.parcel.createMany({
      data: [
        { ...parcel, name: 'Nord', areaHectares: 4 },
        { ...parcel, name: 'Sud', areaHectares: 2.5 },
        { ...parcel, name: 'Vieux', areaHectares: 9, isArchived: true },
      ],
    });
    return { manager, farmId };
  }

  it('is closed to everyone else', async () => {
    const { manager, farmId } = await createFarm(`${WORD} fermé`);
    const technician = await register('TECHNICIAN');
    for (const path of ['overview', 'farms', `farms/${farmId}`, 'accounts']) {
      await get(path, manager).expect(403);
      await get(path, technician).expect(403);
      await request(app.getHttpServer()).get(`/api/admin/${path}`).expect(401);
      await get(path).expect(200);
    }
  });

  it('gives an administrator no access to the data of a farm', async () => {
    for (const path of ['farms/mine', 'parcels', 'stock/items', 'harvests']) {
      const { body } = await request(app.getHttpServer())
        .get(`/api/${path}`)
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .expect(403);
      expect(body.code).toBe('NO_FARM');
    }
  });

  it('counts the farms and the accounts of the platform', async () => {
    const { body: before } = await get('overview').expect(200);
    const { manager } = await createFarm(`${WORD} compté`);
    await register('TECHNICIAN');
    await prisma.user.update({
      where: { id: manager.user.id },
      data: { emailVerifiedAt: new Date() },
    });
    const { body: after } = await get('overview').expect(200);
    // Other test files write at the same time.
    expect(after.farms).toBeGreaterThan(before.farms);
    expect(after.activeFarms).toBeGreaterThan(before.activeFarms);
    expect(after.newFarms).toBeGreaterThan(before.newFarms);
    expect(after.managers).toBeGreaterThan(before.managers);
    expect(after.technicians).toBeGreaterThan(before.technicians);
    expect(after.unverifiedAccounts).toBeGreaterThan(0);
    expect(after.accountsWithoutFarm).toBeGreaterThan(0);
  });

  it('lists the farms, and finds one by name, manager or region', async () => {
    const { manager, farmId } = await createFarm(
      `${WORD} 100% bio`,
      'ORIENTAL',
    );
    await createFarm(`${WORD} 1000 bio`);
    const find = async (query: string) => {
      const { body } = await get(`farms?${query}`).expect(200);
      return (body as FarmPageDto).items;
    };
    expect(await find('search=SUPERVISE%20100%25')).toEqual([
      {
        id: farmId,
        name: `${WORD} 100% bio`,
        region: 'ORIENTAL',
        type: 'INDIVIDUAL',
        managerName: `${WORD} MANAGER`,
        members: 1,
        parcels: 2,
        createdAt: expect.any(String),
        lastSeenAt: expect.any(String),
      },
    ]);
    expect(await find(`search=${manager.user.email}`)).toHaveLength(1);
    const inRegion = await find(`search=${WORD}&region=ORIENTAL`);
    expect(inRegion.map(({ id }) => id)).toEqual([farmId]);
    await get('farms?region=ATLANTIDE').expect(400);
    await get('farms?page=0').expect(400);
  });

  it('shows a farm with its team, and nothing about its money or its place', async () => {
    const { farmId } = await createFarm(`${WORD} détail`);
    const response = await get(`farms/${farmId}`).expect(200);
    const farm = response.body as SupervisedFarmDetailDto;
    expect(Object.keys(farm).sort()).toEqual([
      'createdAt',
      'description',
      'id',
      'lastSeenAt',
      'managerName',
      'members',
      'name',
      'parcelHectares',
      'parcels',
      'region',
      'team',
      'type',
      'usage',
    ]);
    expect(farm).toMatchObject({ parcelHectares: 6.5, parcels: 2 });
    expect(farm.usage).toEqual({
      buildings: 0,
      herds: 0,
      tasks: 0,
      lots: 0,
      pendingInvitations: 0,
    });
    expect(farm.team).toMatchObject([
      { role: 'MANAGER', isEmailVerified: false },
    ]);
    expect(response.text).not.toMatch(/password|argon2|price|cost|geo/i);
    await get('farms/00000000-0000-4000-8000-000000000000').expect(404);
  });

  it('lists the accounts by page, with their farm', async () => {
    const { manager, farmId } = await createFarm(`${WORD} comptes`);
    const { body: found } = await get(
      `accounts?search=${manager.user.email.toUpperCase()}`,
    ).expect(200);
    expect(found).toMatchObject({
      total: 1,
      pageCount: 1,
      items: [
        {
          id: manager.user.id,
          farm: { id: farmId, name: `${WORD} comptes` },
          isEmailVerified: false,
        },
      ],
    });

    const word = 'Pagination';
    await prisma.user.createMany({
      data: Array.from({ length: PAGE_SIZE + 1 }, (_, index) => ({
        fullName: word,
        email: `pagination${index}@ardi.test`,
        passwordHash: '-',
        role: 'TECHNICIAN' as const,
      })),
    });
    const ids = new Set<string>();
    for (const [page, length] of [
      [1, PAGE_SIZE],
      [2, 1],
      [3, 0],
    ]) {
      const { body } = await get(
        `accounts?search=${word}&role=TECHNICIAN&page=${page}`,
      ).expect(200);
      expect(body).toMatchObject({ total: PAGE_SIZE + 1, page, pageCount: 2 });
      expect(body.items).toHaveLength(length);
      for (const { id } of body.items) ids.add(id);
    }
    expect(ids.size).toBe(PAGE_SIZE + 1);
    await get('accounts?role=OTHER').expect(400);
  });
});
