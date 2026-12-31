import type { INestApplicationContext, Type } from '@nestjs/common';
import { DiseasesService } from '../src/animal-health/diseases.service.js';
import type { SaveAnimalLotDto } from '../src/harvests/animal-lot.dto.js';
import type { LotWithCrop } from '../src/harvests/harvest.dto.js';
import { AnimalLotsService } from '../src/harvests/animal-lots.service.js';
import { HarvestsService } from '../src/harvests/harvests.service.js';
import { AnimalsService } from '../src/livestock/animals.service.js';
import { BreedingsService } from '../src/livestock/breedings.service.js';
import { BuildingsService } from '../src/livestock/buildings.service.js';
import type { AddAnimalDto } from '../src/livestock/herd.dto.js';
import { HerdsService } from '../src/livestock/herds.service.js';
import { MovementsService } from '../src/livestock/movements.service.js';
import { ProductionsService } from '../src/livestock/productions.service.js';
import { RationsService } from '../src/livestock/rations.service.js';
import { WeighingsService } from '../src/livestock/weighings.service.js';
import { IssuesService } from '../src/parcels/issues.service.js';
import { ParcelsService } from '../src/parcels/parcels.service.js';
import { SeasonsService } from '../src/parcels/seasons.service.js';
import { today, toDay } from '../src/parcels/season.js';
import { SoilService } from '../src/parcels/soil.service.js';
import type { CreateStockItemDto } from '../src/stock/stock.dto.js';
import { StockService } from '../src/stock/stock.service.js';
import type { RecordTaskDto, SaveTaskDto } from '../src/tasks/task.dto.js';
import { TasksService } from '../src/tasks/tasks.service.js';
import { type DemoTeam, prepareTeam } from './accounts.js';
import * as places from './places.js';

const NAME = 'Coopérative Al Amal (démonstration)';
const DAY = 86_400_000;

/** Everything is dated from today: the periods that run would otherwise be over. */
const dayIn = (days: number) =>
  toDay(new Date(Date.parse(today()) + days * DAY));
const daysAgo = (days: number) => dayIn(-days);

/**
 * Fills the demonstration farm through the services of the API, so each rule applies as
 * it does on the website: stock, costs, pre-harvest intervals, withdrawal periods.
 *
 * To complete it with a new feature: add a step here, and its tables to emptyFarm if
 * they do not go away with a parcel, a herd or a task.
 */
export async function createDemoFarm(
  app: INestApplicationContext,
  password: string,
): Promise<{ name: string; lotCode: string }> {
  const team = await prepareTeam(app, password, {
    name: NAME,
    description:
      'Exploitation inventée pour essayer Ardi : cultures, élevage, stocks et récoltes.',
    outline: places.FARM,
  });
  const farm = open(app, team);
  const parcels = await addParcels(farm);
  const items = await addStock(farm);
  const herds = await addLivestock(farm);
  const lotCode = await workOnParcels(farm, parcels, items);
  await declareLots(farm, herds);
  await feedTheFarm(farm, parcels, herds, items);
  await careForHerds(farm, herds, items);
  await feedHerds(farm, herds, items);
  await recordProductions(farm, herds);
  await planWorks(farm, parcels, herds, items);
  return { name: NAME, lotCode };
}

type DemoFarm = ReturnType<typeof open>;

/** The services, with the team that uses them. */
function open(app: INestApplicationContext, team: DemoTeam) {
  const get = <T>(service: Type<T>): T => app.get(service, { strict: false });
  return {
    ...team,
    parcels: get(ParcelsService),
    seasons: get(SeasonsService),
    soil: get(SoilService),
    issues: get(IssuesService),
    stock: get(StockService),
    tasks: get(TasksService),
    harvests: get(HarvestsService),
    animalLots: get(AnimalLotsService),
    buildings: get(BuildingsService),
    herds: get(HerdsService),
    animals: get(AnimalsService),
    movements: get(MovementsService),
    diseases: get(DiseasesService),
    rations: get(RationsService),
    breedings: get(BreedingsService),
    productions: get(ProductionsService),
    weighings: get(WeighingsService),
  };
}

type Ids<T extends (...args: never[]) => Promise<unknown>> = Awaited<
  ReturnType<T>
>;

/** Six parcels: monoculture, crops of one family, poor soil, and one where all is well. */
async function addParcels({ farmId, parcels, seasons, soil }: DemoFarm) {
  const wheat = await parcels.create(farmId, {
    name: 'Bir Nord',
    polygon: places.NORTH_WELL,
    soilType: 'TIRS',
    irrigationSystem: 'RAINFED',
    crop: { code: 'SOFT_WHEAT', sowingDate: daysAgo(45) },
  });
  // Third year of wheat in a row: the monoculture alert.
  for (const [sown, ended] of [
    [410, 200],
    [775, 565],
  ]) {
    await seasons.addPast(farmId, wheat.id, {
      code: 'SOFT_WHEAT',
      sowingDate: daysAgo(sown),
      endDate: daysAgo(ended),
    });
  }

  const tomato = await parcels.create(farmId, {
    name: 'Jnan du puits',
    polygon: places.GARDEN,
    soilType: 'HAMRI',
    irrigationSystem: 'DRIP',
    crop: { code: 'TOMATO', sowingDate: daysAgo(125) },
  });
  await seasons.addPast(farmId, tomato.id, {
    code: 'FABA_BEAN',
    sowingDate: daysAgo(400),
    endDate: daysAgo(250),
  });

  const potato = await parcels.create(farmId, {
    name: 'Les Buttes',
    polygon: places.HILLOCKS,
    soilType: 'RMEL',
    irrigationSystem: 'SPRINKLER',
    crop: { code: 'POTATO', sowingDate: daysAgo(65) },
  });
  // Another crop, but of the same family.
  await seasons.addPast(farmId, potato.id, {
    code: 'PEPPER',
    sowingDate: daysAgo(270),
    endDate: daysAgo(120),
  });

  const bean = await parcels.create(farmId, {
    name: 'Grande pièce',
    polygon: places.GREAT_FIELD,
    soilType: 'HAMRI',
    irrigationSystem: 'RAINFED',
    crop: { code: 'FABA_BEAN', sowingDate: daysAgo(55) },
  });
  await seasons.addPast(farmId, bean.id, {
    code: 'BARLEY',
    sowingDate: daysAgo(400),
    endDate: daysAgo(210),
  });

  const alfalfa = await parcels.create(farmId, {
    name: 'Prairie',
    polygon: places.MEADOW,
    soilType: 'DEHS',
    irrigationSystem: 'GRAVITY',
    crop: { code: 'ALFALFA', sowingDate: daysAgo(290) },
  });
  const olive = await parcels.create(farmId, {
    name: 'Oliveraie',
    polygon: places.OLIVE_GROVE,
    soilType: 'BIAD',
    irrigationSystem: 'DRIP',
    crop: { code: 'OLIVE', sowingDate: '2009-02-15' },
  });

  const analyse = (
    parcelId: string,
    day: number,
    [ph, nitrogenN, phosphorusP, potassiumK, organicMatter, salinityEC]: [
      number,
      number,
      number,
      number,
      number,
      number,
    ],
  ) =>
    soil.add(farmId, parcelId, {
      analysisDate: daysAgo(day),
      ph,
      nitrogenN,
      phosphorusP,
      potassiumK,
      organicMatter,
      salinityEC,
      salinityMethod: 'SATURATED_PASTE',
    });
  await analyse(wheat.id, 70, [7.4, 11, 14, 260, 1.6, 1.2]);
  await analyse(tomato.id, 480, [7.6, 12, 12, 190, 1.1, 2.1]);
  await analyse(tomato.id, 140, [7, 26, 24, 280, 1.8, 1.9]);
  // Too salty for potatoes, and poor in organic matter.
  await analyse(potato.id, 80, [7.1, 14, 16, 210, 0.9, 3.8]);
  await analyse(bean.id, 75, [7.2, 6, 24, 270, 2.3, 1.1]);
  await analyse(olive.id, 200, [8, 14, 19, 250, 1.5, 1.4]);

  return {
    wheat: wheat.id,
    tomato: tomato.id,
    potato: potato.id,
    bean: bean.id,
    alfalfa: alfalfa.id,
    olive: olive.id,
  };
}

/** What is there at the beginning. The works below use it, down to a few alerts. */
async function addStock({ farmId, manager, stock }: DemoFarm) {
  const add = async (
    name: string,
    category: CreateStockItemDto['category'],
    unit: CreateStockItemDto['unit'],
    quantity: number,
    unitCost: number,
    lowStockThreshold: number,
  ) => {
    const { item } = await stock.create(manager, farmId, {
      name,
      category,
      unit,
      lowStockThreshold,
      entry: { quantity, unitCost, date: daysAgo(420) },
    });
    return item.id;
  };
  return {
    wheatSeed: await add('Semence de blé tendre', 'SEED', 'KG', 400, 6.5, 0),
    beanSeed: await add('Semence de fève', 'SEED', 'KG', 80, 14, 0),
    potatoSeed: await add('Plants de pomme de terre', 'SEED', 'KG', 1200, 9, 0),
    dap: await add('DAP 18-46', 'FERTILIZER', 'KG', 600, 7.8, 100),
    urea: await add('Urée 46 %', 'FERTILIZER', 'KG', 300, 5.2, 100),
    fungicide: await add('Fongicide mildiou', 'PHYTO', 'LITER', 12, 185, 2),
    insecticide: await add('Insecticide', 'PHYTO', 'LITER', 5, 240, 1),
    feed: await add('Aliment pondeuses', 'FEED', 'KG', 2060, 4.6, 500),
    broilerFeed: await add('Aliment poulets', 'FEED', 'KG', 900, 5.2, 100),
    hay: await add('Foin de luzerne', 'FEED', 'KG', 1600, 1.8, 300),
    barley: await add('Orge en grain', 'FEED', 'KG', 900, 3.9, 200),
    vaccine: await add('Vaccin Newcastle', 'VETERINARY', 'UNIT', 600, 0.9, 200),
    antibiotic: await add(
      'Antibiotique injectable',
      'VETERINARY',
      'UNIT',
      10,
      85,
      3,
    ),
    powder: await add(
      'Antibiotique en eau de boisson',
      'VETERINARY',
      'KG',
      6,
      320,
      1,
    ),
    crates: await add('Caisses de récolte', 'OTHER', 'UNIT', 250, 18, 50),
  };
}

/** Cows followed one by one, sheep above the capacity of their building, and hens. */
async function addLivestock(farm: DemoFarm) {
  const { farmId, manager, buildings, herds, animals, movements } = farm;
  const cowshed = await buildings.create(farmId, {
    name: 'Étable du puits',
    type: 'COWSHED',
    longitude: -7.953016,
    latitude: 31.556985,
    capacity: 12,
  });
  const sheepfold = await buildings.create(farmId, {
    name: 'Bergerie',
    type: 'SHEEPFOLD',
    longitude: -7.953652,
    latitude: 31.555221,
    capacity: 40,
  });
  const henhouse = await buildings.create(farmId, {
    name: 'Poulailler sud',
    type: 'POULTRY_HOUSE',
    longitude: -7.951955,
    latitude: 31.554479,
    capacity: 650,
  });

  const cows = await herds.create(farmId, {
    name: 'Laitières',
    species: 'CATTLE',
    tracking: 'INDIVIDUAL',
    breed: 'Holstein',
    buildingId: cowshed.id,
  });
  const addCow = async (
    tagNumber: string,
    name: string,
    age: number,
    values: Partial<AddAnimalDto> = {},
  ) => {
    const { animals: all } = await animals.add(
      farmId,
      cows.herd.id,
      manager.role,
      {
        tagNumber,
        name,
        breed: 'Holstein',
        sex: 'FEMALE',
        birthDate: daysAgo(age),
        entryType: 'INITIAL',
        entryDate: daysAgo(400),
        ...values,
      },
    );
    return all.find((animal) => animal.tagNumber === tagNumber)!.id;
  };
  const yasmine = await addCow('MA 0412', 'Yasmine', 2300);
  const warda = await addCow('MA 0415', 'Warda', 2150);
  const nejma = await addCow('MA 0420', 'Nejma', 1900);
  const zina = await addCow('MA 0502', 'Zina', 1500);
  const louiza = await addCow('MA 0507', 'Louiza', 1420);
  const rahma = await addCow('MA 0611', 'Rahma', 900);
  const born = { entryType: 'BIRTH', entryDate: undefined } as const;
  const amira = await addCow('MA 0703', 'Amira', 95, {
    ...born,
    motherId: warda,
  });
  const calf = await addCow('MA 0698', 'Atlas', 210, {
    ...born,
    sex: 'MALE',
    motherId: yasmine,
  });
  await movements.record(farmId, cows.herd.id, manager.role, {
    type: 'SALE',
    date: daysAgo(18),
    animalIds: [calf],
    amount: 9500,
    notes: 'Vendu au souk',
  });

  const sheep = await herds.create(farmId, {
    name: 'Brebis Sardi',
    species: 'SHEEP',
    tracking: 'BATCH',
    breed: 'Sardi',
    origin: 'Souk de Settat',
    buildingId: sheepfold.id,
    entry: {
      type: 'PURCHASE',
      date: daysAgo(330),
      quantity: 34,
      amount: 40800,
    },
  });
  const hens = await herds.create(farmId, {
    name: 'Pondeuses',
    species: 'POULTRY',
    tracking: 'BATCH',
    breed: 'Isa Brown',
    origin: 'Couvoir de Marrakech',
    buildingId: henhouse.id,
    entry: {
      type: 'PURCHASE',
      date: daysAgo(150),
      quantity: 600,
      amount: 33000,
    },
  });
  const count = (
    herdId: string,
    type: 'SALE' | 'DEATH',
    day: number,
    quantity: number,
    notes?: string,
    amount?: number,
  ) =>
    movements.record(farmId, herdId, manager.role, {
      type,
      date: daysAgo(day),
      quantity,
      notes,
      amount,
    });
  await breedAnimals(farm, cows.herd.id, sheep.herd.id, {
    louiza,
    rahma,
    zina,
  });
  await count(sheep.herd.id, 'SALE', 10, 5, 'Agneaux vendus au souk', 7250);
  await count(hens.herd.id, 'DEATH', 80, 4);
  // More than 3 % of the hens in a week: the abnormal mortality.
  await count(hens.herd.id, 'DEATH', 4, 9);
  await count(hens.herd.id, 'DEATH', 2, 14, 'Toux et baisse de la ponte');

  // They live outside: their weight shows how well they use their feed.
  const broilers = await herds.create(farmId, {
    name: 'Poulets de chair',
    species: 'POULTRY',
    tracking: 'BATCH',
    breed: 'Beldi croisé',
    origin: 'Couvoir de Marrakech',
    entry: { type: 'PURCHASE', date: daysAgo(35), quantity: 180, amount: 1620 },
  });

  return {
    cows: cows.herd.id,
    sheep: sheep.herd.id,
    hens: hens.herd.id,
    broilers: broilers.herd.id,
    warda,
    amira,
    /** Those that give milk. The others are too young, or close to calving. */
    milked: { yasmine, warda, nejma, zina },
  };
}

/** A birth in a week, one after a failure, and the lambs of the last season. */
async function breedAnimals(
  { farmId, breedings }: DemoFarm,
  cows: string,
  sheep: string,
  { louiza, rahma, zina }: Record<'louiza' | 'rahma' | 'zina', string>,
): Promise<void> {
  const inseminate = (animalId: string, day: number, sire: string) =>
    breedings.add(farmId, cows, {
      animalId,
      sire,
      type: 'INSEMINATION',
      date: daysAgo(day),
    });
  await inseminate(louiza, 276, 'Semence Holstein HO-2217');
  await inseminate(zina, 60, 'Semence Holstein HO-2217');
  // She came back on heat three weeks later: the one before did not take.
  await inseminate(zina, 39, 'Semence Holstein HO-1840');
  await breedings.add(farmId, cows, {
    animalId: rahma,
    type: 'MATING',
    date: daysAgo(110),
    sire: 'Taureau du voisin',
  });

  const mate = (day: number, females: number) =>
    breedings.add(farmId, sheep, {
      females,
      type: 'MATING',
      date: daysAgo(day),
      sire: 'Bélier Sardi',
    });
  const [first] = await mate(212, 20);
  await breedings.recordBirth(farmId, sheep, first.id, {
    date: daysAgo(60),
    quantity: 17,
    isOver: true,
  });
  await mate(138, 12);
}

/** The past works, in their order, then the lots. Gives the code of one to show. */
async function workOnParcels(
  farm: DemoFarm,
  parcels: Ids<typeof addParcels>,
  items: Ids<typeof addStock>,
): Promise<string> {
  const { farmId, manager, technician, issues, stock, harvests } = farm;
  const done = recorder(farm);
  const harvest = (
    parcelId: string,
    day: number,
    quantityKg: number,
    qualityGrade: LotWithCrop['qualityGrade'],
    prices: { estimatedPricePerKg?: number; actualPricePerKg?: number },
  ) =>
    harvests.create(manager, farmId, parcelId, {
      harvestDate: daysAgo(day),
      quantityKg,
      qualityGrade,
      ...prices,
    });
  const days = (quantity: number) =>
    ({ quantity, unit: 'DAY', unitCost: 100 }) as const;

  const { wheat, tomato, potato, bean, alfalfa, olive } = parcels;
  await workLastYear();
  await done(410, wheat, 'SOWING', 'Semis du blé', {
    inputs: [{ itemId: items.wheatSeed, quantity: 150 }],
    labor: days(2),
  });
  await done(330, wheat, 'FERTILIZATION', 'Urée au tallage', {
    inputs: [{ itemId: items.urea, quantity: 110 }],
    labor: days(1),
  });
  await done(200, wheat, 'HARVEST', 'Moisson du blé', { labor: days(3) });
  await harvest(wheat, 200, 2650, 'B', { actualPricePerKg: 3.1 });

  await done(125, tomato, 'SOWING', 'Plantation des tomates', {
    labor: days(6),
  });
  await done(100, tomato, 'FERTILIZATION', 'Engrais de fond', {
    inputs: [{ itemId: items.dap, quantity: 90 }],
    labor: days(1),
  });
  await done(90, tomato, 'WEEDING', 'Désherbage à la main', {
    labor: { quantity: 14, unit: 'HOUR', unitCost: 15 },
  });
  for (const [day, waterVolumeM3] of [
    [85, 95],
    [60, 90],
    [35, 80],
    [12, 70],
  ]) {
    await done(day, tomato, 'IRRIGATION', 'Goutte-à-goutte', {
      waterVolumeM3,
      labor: { quantity: 2, unit: 'HOUR', unitCost: 15 },
    });
  }

  await done(65, potato, 'SOWING', 'Plantation des pommes de terre', {
    inputs: [
      { itemId: items.potatoSeed, quantity: 1150 },
      { itemId: items.dap, quantity: 120 },
    ],
    labor: days(5),
  });
  await done(40, potato, 'IRRIGATION', 'Aspersion après la levée', {
    waterVolumeM3: 160,
  });
  await done(55, bean, 'SOWING', 'Semis des fèves', {
    inputs: [{ itemId: items.beanSeed, quantity: 70 }],
    labor: days(2),
  });
  await done(45, wheat, 'SOWING', 'Semis du blé', {
    inputs: [
      { itemId: items.wheatSeed, quantity: 150 },
      { itemId: items.dap, quantity: 130 },
    ],
    labor: days(2),
  });
  await done(30, alfalfa, 'IRRIGATION', 'Tour d’eau de la séguia', {
    waterVolumeM3: 420,
    labor: { quantity: 5, unit: 'HOUR', unitCost: 15 },
  });

  // The orchard: treated in time, then harvested once the interval is over.
  await done(75, olive, 'PHYTO_TREATMENT', 'Contre la mouche de l’olive', {
    inputs: [{ itemId: items.insecticide, quantity: 1.2 }],
    darDays: 21,
    labor: days(1),
  });
  await done(38, olive, 'HARVEST', 'Cueillette des olives', {
    inputs: [{ itemId: items.crates, quantity: 40 }],
    labor: days(12),
  });
  await harvest(olive, 38, 1380, 'A', { actualPricePerKg: 8.5 });
  await harvest(olive, 25, 740, 'B', { estimatedPricePerKg: 7 });

  await harvest(tomato, 28, 1850, 'A', { actualPricePerKg: 4.2 });
  await harvest(tomato, 16, 2300, 'B', { actualPricePerKg: 3.4 });
  // Written down after the lot of day 16: its page now says that the DAR is not respected.
  await done(19, tomato, 'PHYTO_TREATMENT', 'Contre l’oïdium', {
    inputs: [{ itemId: items.fungicide, quantity: 0.8 }],
    darDays: 7,
    labor: days(1),
    notes: 'Noté en retard, après la récolte.',
  });
  const { lotCode } = await harvest(tomato, 6, 2050, 'A', {
    estimatedPricePerKg: 4.5,
  });
  // The interval that runs today: no harvest on this parcel for five more days.
  await done(2, tomato, 'PHYTO_TREATMENT', 'Contre le mildiou', {
    inputs: [{ itemId: items.fungicide, quantity: 1 }],
    darDays: 7,
    labor: days(1),
  });

  await issues.add(technician.id, farmId, tomato, {
    kind: 'DISEASE',
    name: 'Oïdium',
    severity: 'MEDIUM',
    observedOn: daysAgo(21),
    resolvedOn: daysAgo(9),
  });
  await issues.add(technician.id, farmId, potato, {
    kind: 'DISEASE',
    name: 'Mildiou',
    severity: 'HIGH',
    observedOn: daysAgo(1),
    notes: 'Taches brunes sur un tiers des plants, près du chemin.',
  });
  await issues.add(manager.id, farmId, wheat, {
    kind: 'PEST',
    name: 'Pucerons',
    severity: 'LOW',
    observedOn: daysAgo(5),
  });

  await stock.record(manager, farmId, items.fungicide, {
    reason: 'PURCHASE',
    date: daysAgo(1),
    quantity: 3,
    unitCost: 198,
  });
  await stock.record(technician, farmId, items.crates, {
    reason: 'LOSS',
    date: daysAgo(1),
    quantity: 12,
    notes: 'Caisses cassées',
  });
  return lotCode;

  /** The year before, sold: the profitability compares the two. Barley lost money. */
  async function workLastYear(): Promise<void> {
    await done(460, olive, 'IRRIGATION', 'Goutte-à-goutte', {
      waterVolumeM3: 85,
      labor: { quantity: 2, unit: 'HOUR', unitCost: 15 },
    });
    await done(400, olive, 'HARVEST', 'Cueillette des olives', {
      labor: days(9),
    });
    await harvest(olive, 400, 1650, 'A', { actualPricePerKg: 7.8 });

    await done(399, tomato, 'SOWING', 'Semis des fèves', { labor: days(2) });
    await done(310, tomato, 'IRRIGATION', 'Goutte-à-goutte', {
      waterVolumeM3: 120,
      labor: { quantity: 2, unit: 'HOUR', unitCost: 15 },
    });
    await done(255, tomato, 'HARVEST', 'Cueillette des fèves', {
      labor: days(5),
    });
    await harvest(tomato, 255, 1150, 'B', { actualPricePerKg: 4 });

    await done(398, bean, 'SOWING', 'Semis de l’orge', { labor: days(2) });
    await done(320, bean, 'FERTILIZATION', 'Urée au tallage', {
      inputs: [{ itemId: items.urea, quantity: 60 }],
      labor: days(1),
    });
    await done(212, bean, 'HARVEST', 'Moisson de l’orge', {
      labor: days(4),
      notes: 'Peu de pluie au printemps : petite récolte.',
    });
    await harvest(bean, 212, 240, 'C', { actualPricePerKg: 2.9 });

    await done(268, potato, 'SOWING', 'Plantation des poivrons', {
      inputs: [{ itemId: items.dap, quantity: 80 }],
      labor: days(6),
    });
    for (const day of [235, 205, 175]) {
      await done(day, potato, 'IRRIGATION', 'Aspersion', {
        waterVolumeM3: 110,
      });
    }
    await done(160, potato, 'HARVEST', 'Cueillette des poivrons', {
      labor: days(8),
    });
    await harvest(potato, 160, 1900, 'A', { actualPricePerKg: 5.2 });
  }
}

/** What it grows feeds the cows, and their manure feeds a parcel. */
async function feedTheFarm(
  farm: DemoFarm,
  { alfalfa, bean }: Ids<typeof addParcels>,
  { cows }: Ids<typeof addLivestock>,
  { hay }: Ids<typeof addStock>,
): Promise<void> {
  const { farmId, manager, harvests, stock } = farm;
  const done = recorder(farm);
  const days = (quantity: number) =>
    ({ quantity, unit: 'DAY', unitCost: 100 }) as const;
  await done(48, alfalfa, 'HARVEST', 'Coupe de la luzerne', {
    labor: days(6),
  });
  const { id } = await harvests.create(manager, farmId, alfalfa, {
    harvestDate: daysAgo(44),
    quantityKg: 1800,
    qualityGrade: 'A',
    estimatedPricePerKg: 1.9,
  });
  await harvests.stock(manager, farmId, id, {
    itemId: hay,
    date: daysAgo(43),
    quantityKg: 1200,
  });

  const { item } = await stock.collectManure(manager, farmId, cows, {
    newItemName: 'Fumier',
    date: daysAgo(62),
    quantity: 4000,
    unitCost: 0.2,
  });
  await done(56, bean, 'FERTILIZATION', 'Épandage du fumier', {
    inputs: [{ itemId: item.id, quantity: 3000 }],
    labor: days(1),
  });
}

/** The eggs and the milk sold during the month, before the last cares. */
async function declareLots(
  farm: DemoFarm,
  { cows, hens }: Ids<typeof addLivestock>,
): Promise<void> {
  const declare = declarer(farm);
  await declare(hens, 28, 22, 3650, { actualPricePerUnit: 1.1 });
  await declare(hens, 21, 15, 3660, { actualPricePerUnit: 1.15 });
  await declare(hens, 14, 8, 3640, { actualPricePerUnit: 1.15 });
  // The hens are treated on its last day: its page says that the wait is not respected.
  await declare(hens, 7, 1, 3400, { estimatedPricePerUnit: 1.2 });
  await declare(cows, 30, 21, 735, { actualPricePerUnit: 4.6 });
  await declare(cows, 20, 11, 740, { actualPricePerUnit: 4.6 });
  await declare(cows, 10, 4, 515, { estimatedPricePerUnit: 4.7 });
}

const declarer =
  ({ farmId, manager, animalLots }: DemoFarm) =>
  (
    herdId: string,
    firstDay: number,
    lastDay: number,
    quantity: number,
    prices: Partial<SaveAnimalLotDto> = {},
  ) =>
    animalLots.create(manager, farmId, herdId, {
      firstDay: daysAgo(firstDay),
      lastDay: daysAgo(lastDay),
      quantity,
      qualityGrade: 'A',
      ...prices,
    });

/**
 * The health record. These withdrawal periods are examples made to be seen in Ardi, not
 * veterinary values.
 */
async function careForHerds(
  farm: DemoFarm,
  { cows, sheep, hens, warda }: Ids<typeof addLivestock>,
  items: Ids<typeof addStock>,
): Promise<void> {
  const { farmId, technician, diseases } = farm;
  const done = recorder(farm, 'herdId');

  await done(120, hens, 'VACCINATION', 'Vaccin : Newcastle', {
    inputs: [{ itemId: items.vaccine, quantity: 600 }],
    withdrawal: { meatDays: 0, eggDays: 0 },
    nextOn: dayIn(6),
  });
  // Over for the lambs sold since.
  await done(45, sheep, 'VACCINATION', 'Vaccin : Entérotoxémie', {
    withdrawal: { meatDays: 21, milkDays: 0 },
    nextOn: dayIn(12),
  });
  await done(20, cows, 'VET_VISIT', 'Visite du vétérinaire', {
    notes: 'Contrôle des gestations, rien à signaler.',
  });

  await diseases.add(technician.id, farmId, cows, {
    animalId: warda,
    name: 'Mammite',
    severity: 'MEDIUM',
    observedOn: daysAgo(3),
  });
  // One cow only: the milk and the sale of the others stay free.
  await done(2, cows, 'VET_TREATMENT', 'Antibiotique contre la mammite', {
    animalIds: [warda],
    inputs: [{ itemId: items.antibiotic, quantity: 3 }],
    dosage: '1 injection par jour',
    durationDays: 3,
    withdrawal: { meatDays: 14, milkDays: 5 },
  });
  await diseases.add(technician.id, farmId, hens, {
    name: 'Bronchite infectieuse',
    severity: 'HIGH',
    observedOn: daysAgo(4),
    notes: 'Le vétérinaire est prévenu.',
  });
  // The whole batch: neither eggs nor hens can be sold.
  await done(1, hens, 'VET_TREATMENT', 'Antibiotique dans l’eau de boisson', {
    inputs: [{ itemId: items.powder, quantity: 2.5 }],
    dosage: '1 g par litre d’eau',
    durationDays: 5,
    withdrawal: { meatDays: 10, eggDays: 7 },
  });
}

/** What each herd eats in a day, what was given out, and the hours of work. */
async function feedHerds(
  farm: DemoFarm,
  { cows, sheep, hens, broilers }: Ids<typeof addLivestock>,
  items: Ids<typeof addStock>,
): Promise<void> {
  const { farmId, manager, rations, stock } = farm;
  const done = recorder(farm, 'herdId');
  const feed = (herdId: string, itemId: string, quantityPerDay: number) =>
    rations.save(farmId, herdId, { lines: [{ itemId, quantityPerDay }] });
  const give = (
    day: number,
    herdId: string,
    itemId: string,
    quantity: number,
    durationDays: number,
  ) =>
    done(day, herdId, 'FEEDING', `Ration de ${durationDays} jours`, {
      inputs: [{ itemId, quantity }],
      durationDays,
    });

  await feed(hens, items.feed, 65);
  await feed(broilers, items.broilerFeed, 18);
  await feed(sheep, items.barley, 23);
  await feed(cows, items.hay, 45);

  await give(35, broilers, items.broilerFeed, 80, 14);
  await give(21, broilers, items.broilerFeed, 190, 14);
  await give(7, broilers, items.broilerFeed, 240, 14);
  await give(24, cows, items.hay, 315, 7);
  await give(17, cows, items.hay, 315, 7);
  await give(10, cows, items.hay, 315, 7);
  await give(3, cows, items.hay, 315, 7);
  // Finished yesterday: the ewes wait for theirs.
  await give(7, sheep, items.barley, 161, 7);
  await give(21, hens, items.feed, 480, 7);
  await give(14, hens, items.feed, 480, 7);
  await give(7, hens, items.feed, 480, 7);
  await stock.record(manager, farmId, items.feed, {
    reason: 'PURCHASE',
    date: daysAgo(3),
    quantity: 250,
    unitCost: 4.9,
  });
  const work = (day: number, herdId: string, title: string, hours: number) =>
    done(day, herdId, 'OTHER', title, {
      labor: { quantity: hours, unit: 'HOUR', unitCost: 15 },
    });
  await work(3, cows, 'Traite du mois', 90);
  await work(3, hens, 'Ramassage des œufs du mois', 45);
  await work(6, broilers, 'Surveillance de la bande', 14);
  // Leaves less than the threshold.
  await give(0, hens, items.feed, 455, 7);
}

const RECORDED_DAYS = 30;

/** The milk and the eggs of a month, then a few weights. */
async function recordProductions(
  farm: DemoFarm,
  { cows, sheep, hens, broilers, milked, amira }: Ids<typeof addLivestock>,
): Promise<void> {
  const { farmId, productions, weighings } = farm;
  // The same small ups and downs each time, so that the farm is always the same.
  const wave = (day: number, step: number) => Math.sin(day * step);
  const liters = (value: number) => Math.round(value * 2) / 2;
  for (let day = RECORDED_DAYS; day >= 1; day--) {
    // Sick for four days: fewer eggs, and more of them broken.
    const drop = day <= 4 ? (5 - day) * 22 : 0;
    await productions.save(farmId, hens, daysAgo(day), {
      quantity: Math.round(532 + 9 * wave(day, 1.7)) - drop,
      brokenEggs: Math.round(6 + 3 * wave(day, 2.3)) + (drop > 0 ? 5 : 0),
    });
    const milk = (animalId: string, usual: number, step: number) => ({
      animalId,
      quantity: liters(usual + wave(day, step)),
    });
    await productions.save(farmId, cows, daysAgo(day), {
      animals: [
        milk(milked.yasmine, 21, 1.3),
        // The mastitis takes half of her milk away.
        milk(milked.warda, day <= 3 ? 9 : 18, 1.9),
        milk(milked.nejma, 19.5, 2.1),
        milk(milked.zina, 16, 1.1),
      ],
    });
  }

  // Without the milk of the treated cow. Its price is not known yet.
  await declarer(farm)(cows, 2, 1, 110);

  await weighings.record(farmId, sheep, {
    date: daysAgo(12),
    weightKg: 36,
    animalCount: 8,
  });
  for (const [day, weightKg] of [
    [35, 0.045],
    [21, 0.36],
    [7, 0.98],
    [0, 1.38],
  ]) {
    await weighings.record(farmId, broilers, {
      date: daysAgo(day),
      weightKg,
      animalCount: 20,
    });
  }
  for (const [day, weightKg] of [
    [60, 71],
    [30, 95.5],
    [1, 121],
  ]) {
    await weighings.record(farmId, cows, {
      date: daysAgo(day),
      animals: [{ animalId: amira, weightKg }],
    });
  }
}

/** What remains to do: late, today, and in the days to come. */
async function planWorks(
  { farmId, manager, technician, tasks, movements }: DemoFarm,
  { wheat, tomato, potato, bean, alfalfa, olive }: Ids<typeof addParcels>,
  { cows, hens }: Ids<typeof addLivestock>,
  items: Ids<typeof addStock>,
): Promise<void> {
  const plan = (
    inDays: number,
    type: SaveTaskDto['type'],
    title: string,
    values: Partial<SaveTaskDto>,
  ) =>
    tasks.create(manager, farmId, {
      type,
      title,
      scheduledDate: dayIn(inDays),
      assignedToId: technician.id,
      inputs: [],
      ...values,
    });

  await plan(-1, 'CLEANING', 'Nettoyer le poulailler', { herdId: hens });
  const { id } = await plan(0, 'IRRIGATION', 'Goutte-à-goutte', {
    parcelId: tomato,
    waterVolumeM3: 65,
  });
  await tasks.start(farmId, id);
  await plan(1, 'PHYTO_TREATMENT', 'Traitement : Mildiou', {
    parcelId: potato,
    inputs: [{ itemId: items.fungicide, quantity: 1.5 }],
    darDays: 14,
  });
  await plan(2, 'IRRIGATION', 'Tour d’eau de la séguia', {
    parcelId: alfalfa,
    waterVolumeM3: 400,
  });
  await plan(3, 'FERTILIZATION', 'Urée au tallage', {
    parcelId: wheat,
    inputs: [{ itemId: items.urea, quantity: 95 }],
    labor: { quantity: 1, unit: 'DAY', unitCost: 100 },
  });
  await plan(4, 'VET_VISIT', 'Visite du vétérinaire', {
    herdId: cows,
    assignedToId: manager.id,
  });
  // The first day on which it is allowed again.
  await plan(5, 'HARVEST', 'Cueillette des tomates', {
    parcelId: tomato,
    labor: { quantity: 4, unit: 'DAY', unitCost: 100 },
  });
  await plan(9, 'WEEDING', 'Désherbage des fèves', { parcelId: bean });
  await plan(20, 'OTHER', 'Taille des oliviers', {
    parcelId: olive,
    assignedToId: manager.id,
  });
  const cancelled = await plan(7, 'OTHER', 'Réparer la clôture', {
    parcelId: alfalfa,
  });
  await tasks.cancel(farmId, cancelled.id);

  await movements.startGrazing(farmId, cows, {
    parcelId: alfalfa,
    startDate: daysAgo(6),
  });
}

/** Writes down a work done some days ago, on a parcel or on a herd. */
const recorder =
  (
    { farmId, manager, technician, tasks }: DemoFarm,
    target: 'parcelId' | 'herdId' = 'parcelId',
  ) =>
  (
    day: number,
    id: string,
    type: RecordTaskDto['type'],
    title: string,
    values: Partial<RecordTaskDto> = {},
  ) =>
    // Only the manager gives the price of the labor.
    tasks.record(values.labor ? manager : technician, farmId, {
      type,
      title,
      [target]: id,
      completedOn: daysAgo(day),
      assignedToId: technician.id,
      inputs: [],
      ...values,
    });
