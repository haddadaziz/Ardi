import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { MANAGER_EMAIL, TECHNICIAN_EMAIL } from '../demo/accounts.js';
import { createDemoFarm } from '../demo/farm.js';
import { simulateForecast } from '../demo/weather-server.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import type { HerdHealthDto } from '../src/animal-health/animal-health.dto.js';
import type { ProfitabilityDto } from '../src/analytics/profitability.dto.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { AnimalLotDto } from '../src/harvests/animal-lot.dto.js';
import type { HarvestLotDto } from '../src/harvests/harvest.dto.js';
import type { BreedingDto } from '../src/livestock/breeding.dto.js';
import type { HerdFeedingDto } from '../src/livestock/feeding.dto.js';
import type { HerdDto } from '../src/livestock/herd.dto.js';
import type { HerdProductionDto } from '../src/livestock/production.dto.js';
import type { HerdGrowthDto } from '../src/livestock/weighing.dto.js';
import type { ParcelDto } from '../src/parcels/parcel.dto.js';
import { today } from '../src/parcels/season.js';
import type { StockItemDto } from '../src/stock/stock.dto.js';
import type { WeatherDto } from '../src/weather/weather.dto.js';

const PASSWORD = 'olives-et-soleil';
const TIMEOUT = 60_000;
const REAL = '@vrai.ardi.test';

describe('Demonstration farm', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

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

  afterEach(() => vi.unstubAllGlobals());

  afterAll(async () => {
    await app.close();
  });

  const read = async <T>(path: string, { accessToken }: SessionDto) => {
    const { body } = await request(app.getHttpServer())
      .get(`/api/${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    return body as T;
  };

  async function login(email: string): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return body as SessionDto;
  }

  /** Someone who already uses Ardi, with a farm, a parcel and an item. */
  async function createRealFarm(email: string): Promise<string> {
    const { id: ownerId } = await prisma.user.create({
      data: {
        email,
        fullName: 'Vrai compte',
        passwordHash: 'x',
        role: 'MANAGER',
      },
    });
    const { id: farmId } = await prisma.farm.create({
      data: {
        ownerId,
        name: 'Vraie ferme',
        region: 'ORIENTAL',
        type: 'INDIVIDUAL',
      },
    });
    await prisma.user.update({ where: { id: ownerId }, data: { farmId } });
    await prisma.parcel.create({
      data: {
        farmId,
        name: 'Vraie parcelle',
        polygonGeoJson: {},
        areaHectares: 1,
        soilType: 'TIRS',
        irrigationSystem: 'DRIP',
      },
    });
    // The same name as in the demonstration.
    await prisma.inputItem.create({
      data: { farmId, name: 'Urée 46 %', category: 'FERTILIZER', unit: 'KG' },
    });
    return farmId;
  }

  /** The rows of the demonstration farm, table by table. */
  async function countRows(): Promise<Record<string, number>> {
    const farm = { owner: { email: MANAGER_EMAIL } };
    const inFarm = { where: { farm } };
    const ofParcel = { where: { parcel: { farm } } };
    const ofHerd = { where: { herd: { farm } } };
    const ofTask = { where: { task: { farm } } };
    return {
      members: await prisma.user.count(inFarm),
      invitations: await prisma.invitation.count(inFarm),
      parcels: await prisma.parcel.count(inFarm),
      seasons: await prisma.cropRotation.count(ofParcel),
      soilAnalyses: await prisma.soilAnalysis.count(ofParcel),
      issues: await prisma.cropIssue.count(ofParcel),
      buildings: await prisma.building.count(inFarm),
      herds: await prisma.herd.count(inFarm),
      animals: await prisma.animal.count(inFarm),
      movements: await prisma.herdMovement.count(ofHerd),
      grazings: await prisma.grazing.count(ofHerd),
      diseases: await prisma.animalDisease.count(ofHerd),
      rationLines: await prisma.rationLine.count(ofHerd),
      breedings: await prisma.breeding.count(ofHerd),
      productions: await prisma.production.count(ofHerd),
      weighings: await prisma.weighing.count(ofHerd),
      animalLots: await prisma.animalLot.count(inFarm),
      tasks: await prisma.task.count(inFarm),
      taskInputs: await prisma.taskInput.count(ofTask),
      taskAnimals: await prisma.taskAnimal.count(ofTask),
      items: await prisma.inputItem.count(inFarm),
      stockMovements: await prisma.stockMovement.count({
        where: { inputItem: { farm } },
      }),
      lots: await prisma.harvestLot.count(inFarm),
    };
  }

  /** The other test files write to the same database: only the accounts made here count. */
  const readOthers = () =>
    prisma.user.findMany({
      where: { email: { endsWith: REAL } },
      include: {
        ownedFarm: { include: { parcels: true, inputItems: true } },
      },
      orderBy: { email: 'asc' },
    });

  it(
    'starts again from the same farm, and leaves the others as they are',
    { timeout: TIMEOUT },
    async () => {
      await createRealFarm(`salma${REAL}`);
      const others = await readOthers();

      await createDemoFarm(app, PASSWORD);
      expect(await readOthers()).toEqual(others);
      const counts = await countRows();
      expect(Object.values(counts).every((count) => count > 0)).toBe(true);

      // What someone tried in the farm goes away, and nobody loses their team.
      const { farmId } = await prisma.user.findUniqueOrThrow({
        where: { email: MANAGER_EMAIL },
      });
      const guest = await prisma.user.create({
        data: {
          email: `invite${REAL}`,
          fullName: 'Vraie personne',
          passwordHash: 'x',
          role: 'TECHNICIAN',
          farmId,
        },
      });
      const withGuest = await readOthers();
      const parcel = await prisma.parcel.findFirstOrThrow({
        where: { farmId: farmId! },
      });
      await prisma.task.create({
        data: {
          farmId: farmId!,
          parcelId: parcel.id,
          assignedToId: guest.id,
          title: 'Essai',
          type: 'OTHER',
          scheduledDate: new Date(today()),
        },
      });
      await createDemoFarm(app, PASSWORD);
      expect(await countRows()).toEqual({
        ...counts,
        members: counts.members + 1,
      });
      expect(await readOthers()).toEqual(withGuest);
    },
  );

  it('shows each alert of Ardi', { timeout: TIMEOUT }, async () => {
    const { lotCode } = await createDemoFarm(app, PASSWORD);
    const manager = await login(MANAGER_EMAIL);
    await login(TECHNICIAN_EMAIL);

    const parcels = await read<ParcelDto[]>('parcels', manager);
    const parcel = (name: string) => parcels.find((one) => one.name === name)!;
    expect(parcel('Jnan du puits').dar).not.toBeNull();
    expect(parcel('Bir Nord').rotationAlert).toEqual({
      kind: 'SAME_CROP',
      seasons: 3,
    });
    expect(parcel('Les Buttes')).toMatchObject({
      rotationAlert: { kind: 'SAME_FAMILY' },
      soil: { level: 'POOR' },
      health: { level: 'POOR' },
    });
    expect(parcel('Grande pièce')).toMatchObject({
      rotationAlert: null,
      soil: { level: 'GOOD' },
      health: { level: 'GOOD' },
      dar: null,
    });

    const items = await read<StockItemDto[]>('stock/items', manager);
    const statuses = items.map(({ status }) => status);
    expect(new Set(statuses)).toEqual(new Set(['OK', 'LOW', 'OUT']));
    expect(statuses.filter((status) => status !== 'OK').length).toBeLessThan(6);

    const herds = await read<HerdHealthDto[]>('animal-health', manager);
    const products = herds.flatMap(({ withdrawals }) =>
      withdrawals.map(({ product }) => product),
    );
    expect(products.toSorted()).toEqual(['EGG', 'MEAT', 'MEAT', 'MILK']);
    expect(herds.filter(({ mortality }) => mortality)).toHaveLength(1);
    const named = await read<HerdDto[]>('herds', manager);
    const pathOf = (name: string) =>
      `herds/${named.find((herd) => herd.name === name)!.id}`;
    const feeding = await read<HerdFeedingDto>(
      `${pathOf('Pondeuses')}/feeding`,
      manager,
    );
    expect(feeding.ration[0].daysLeft).toBe(6);
    expect(feeding.distributions).toHaveLength(4);
    const eggs = await read<HerdProductionDto>(
      `${pathOf('Pondeuses')}/productions`,
      manager,
    );
    expect(eggs.week!.perAnimal).toBeLessThan(eggs.weekBefore!.perAnimal);
    expect(eggs.days[0].withheld).toBeGreaterThan(0);
    const growth = await read<HerdGrowthDto>(
      `${pathOf('Poulets de chair')}/weighings`,
      manager,
    );
    expect(growth.conversion?.ratio).toBeCloseTo(1.7, 0);
    const births = await read<BreedingDto[]>('breedings', manager);
    expect(births.map(({ animalName }) => animalName)).toEqual([
      'Louiza',
      null,
      'Rahma',
      'Zina',
    ]);
    const buildings = await read<{ headcount: number; capacity: number }[]>(
      'buildings',
      manager,
    );
    expect(
      buildings.filter(({ headcount, capacity }) => headcount > capacity),
    ).toHaveLength(1);

    const lots = await read<HarvestLotDto[]>('harvests', manager);
    expect(lots.filter(({ brokenDar }) => brokenDar)).toHaveLength(1);
    const { body } = await request(app.getHttpServer())
      .get(`/api/public/lots/${lotCode}`)
      .expect(200);
    expect(body).toMatchObject({ cropCode: 'TOMATO' });
    const animalLots = await read<AnimalLotDto[]>('animal-lots', manager);
    expect(
      animalLots.filter(({ brokenWithdrawal }) => brokenWithdrawal),
    ).toMatchObject([{ type: 'EGG' }]);
  });

  it(
    'compares the profitability of two farming years',
    { timeout: TIMEOUT },
    async () => {
      await createDemoFarm(app, PASSWORD);
      const manager = await login(MANAGER_EMAIL);
      const path = 'analytics/profitability';
      const { seasons, ...current } = await read<ProfitabilityDto>(
        path,
        manager,
      );
      expect(seasons.length).toBeGreaterThan(1);
      expect(current.total.margin).toBeGreaterThan(0);
      expect(current.livestock.margin).toBeGreaterThan(0);
      expect(current.livestock.unpricedLots).toBe(1);
      expect(
        Object.fromEntries(
          current.herds.map(({ product, costPerUnit }) => [
            product,
            costPerUnit! > 0,
          ]),
        ),
      ).toEqual({ MILK: true, EGG: true, MEAT: true });
      const years = await Promise.all(
        seasons.map((season) =>
          read<ProfitabilityDto>(`${path}?season=${season}`, manager),
        ),
      );
      // The hay kept for the cows, and their manure kept for the parcels.
      expect(years.some(({ total }) => total.stockedRevenue > 0)).toBe(true);
      expect(
        years.some(({ livestock }) => livestock.stockedRevenue === 800),
      ).toBe(true);
      const barley = years
        .flatMap(({ crops }) => crops)
        .find(({ cropCode }) => cropCode === 'BARLEY')!;
      // Harvested, and sold at a loss.
      expect(barley.harvestedKg).toBeGreaterThan(0);
      expect(barley.margin).toBeLessThan(0);
    },
  );

  it('refuses to take back a technician from another farm', async () => {
    const farmId = await createRealFarm(`karim${REAL}`);
    const technician = await prisma.user.findUniqueOrThrow({
      where: { email: TECHNICIAN_EMAIL },
    });
    await prisma.user.update({
      where: { id: technician.id },
      data: { farmId },
    });
    const counts = await countRows();
    await expect(createDemoFarm(app, PASSWORD)).rejects.toThrow(
      'autre exploitation',
    );
    expect(await countRows()).toEqual(counts);
    await prisma.user.update({
      where: { id: technician.id },
      data: { farmId: technician.farmId },
    });
  });

  it(
    'has a week of weather with every alert',
    { timeout: TIMEOUT },
    async () => {
      await createDemoFarm(app, PASSWORD);
      const manager = await login(MANAGER_EMAIL);
      vi.stubGlobal('fetch', (url: URL) => {
        const places = url.searchParams.get('latitude')!.split(',');
        const forecasts = places.map(simulateForecast);
        return Promise.resolve(
          Response.json(places.length > 1 ? forecasts : forecasts[0]),
        );
      });
      const { parcels, buildings } = await read<WeatherDto>('weather', manager);
      const alerts = parcels.flatMap((one) => one.alerts);
      expect(new Set(alerts.map(({ type }) => type))).toEqual(
        new Set(['RAIN', 'HEATWAVE', 'LATE_FROST', 'STRONG_WIND']),
      );
      expect(alerts.some(({ tasks }) => tasks.length > 0)).toBe(true);
      expect(buildings.every((one) => one.alerts.length > 0)).toBe(true);
    },
  );
});
