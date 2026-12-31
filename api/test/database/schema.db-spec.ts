import { PrismaPg } from '@prisma/adapter-pg';
import { inject } from 'vitest';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const POLYGON = {
  type: 'Polygon',
  coordinates: [
    [
      [-9.23, 32.3],
      [-9.22, 32.3],
      [-9.22, 32.31],
      [-9.23, 32.3],
    ],
  ],
};
const DAY = new Date('2026-11-01');

describe('Database schema', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
  });
  let counter = 0;

  /** A farm with its manager, one parcel, its current season and one input in stock. */
  async function createFarm() {
    const n = ++counter;
    const owner = await prisma.user.create({
      data: {
        fullName: 'Test',
        email: `manager${n}@ardi.test`,
        passwordHash: 'hash',
        role: 'MANAGER',
      },
    });
    const farm = await prisma.farm.create({
      data: {
        ownerId: owner.id,
        name: `Farm ${n}`,
        region: 'Safi',
        type: 'INDIVIDUAL',
      },
    });
    await prisma.user.update({
      where: { id: owner.id },
      data: { farmId: farm.id },
    });
    const parcel = await prisma.parcel.create({
      data: {
        farmId: farm.id,
        name: 'P1',
        polygonGeoJson: POLYGON,
        areaHectares: 2.5,
        soilType: 'Tirs',
        irrigationSystem: 'DRIP',
      },
    });
    const crop = await prisma.crop.create({
      data: {
        code: `CROP_${n}`,
        name: `Crop ${n}`,
        family: 'Poaceae',
        phMin: 6,
        phMax: 7.5,
        needN: 1,
        needP: 1,
        needK: 1,
        maxSalinityEC: 6,
      },
    });
    const season = await prisma.cropRotation.create({
      data: {
        parcelId: parcel.id,
        cropId: crop.id,
        season: '2026-2027',
        sowingDate: DAY,
      },
    });
    const item = await prisma.inputItem.create({
      data: {
        farmId: farm.id,
        name: 'Urea',
        category: 'FERTILIZER',
        unit: 'KG',
        quantityInStock: 100,
        unitCost: 4.5,
      },
    });
    const task = {
      farmId: farm.id,
      parcelId: parcel.id,
      cropRotationId: season.id,
      assignedToId: owner.id,
      title: 'Task',
      type: 'FERTILIZATION' as const,
      scheduledDate: DAY,
    };
    const lot = {
      farmId: farm.id,
      parcelId: parcel.id,
      cropRotationId: season.id,
      lotCode: `LOT-${n}`,
      harvestDate: DAY,
      quantityKg: 1000,
      qualityGrade: 'A' as const,
      estimatedPricePerKg: 3,
    };
    const herd = await prisma.herd.create({
      data: {
        farmId: farm.id,
        name: 'Cows',
        species: 'CATTLE',
        tracking: 'INDIVIDUAL',
      },
    });
    const cow = await prisma.animal.create({
      data: {
        farmId: farm.id,
        herdId: herd.id,
        tagNumber: 'MA 01',
        sex: 'FEMALE',
      },
    });
    return { owner, farm, parcel, crop, season, item, task, lot, herd, cow };
  }

  const createAnimalLot = (values: object) =>
    prisma.animalLot.create({
      data: {
        farmId: mine.farm.id,
        herdId: mine.herd.id,
        lotCode: 'LOT-MILK',
        type: 'MILK',
        firstDay: DAY,
        lastDay: DAY,
        quantity: 10,
        qualityGrade: 'A',
        ...values,
      },
    });

  type Fixture = Awaited<ReturnType<typeof createFarm>>;
  let mine: Fixture;
  let other: Fixture;

  beforeAll(async () => {
    mine = await createFarm();
    other = await createFarm();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('stores a full chain, from the task to the harvest lot', async () => {
    const task = await prisma.task.create({
      data: {
        ...mine.task,
        laborQuantity: 2.5,
        laborUnit: 'DAY',
        laborUnitCost: 120,
      },
    });
    await prisma.taskInput.create({
      data: { taskId: task.id, inputItemId: mine.item.id, quantity: 12.5 },
    });
    const lot = await prisma.harvestLot.create({
      data: mine.lot,
      include: { cropRotation: { include: { crop: true } } },
    });
    expect(lot.cropRotation.crop.name).toBe(mine.crop.name);
    expect(lot.quantityKg.toNumber()).toBe(1000);
  });

  it('cancels everything when the stock is too low inside a transaction', async () => {
    const task = await prisma.task.create({ data: mine.task });
    await expect(
      prisma.$transaction([
        prisma.task.update({
          where: { id: task.id },
          data: { status: 'COMPLETED', completedAt: new Date() },
        }),
        prisma.inputItem.update({
          where: { id: mine.item.id },
          data: { quantityInStock: { decrement: 100.001 } },
        }),
      ]),
    ).rejects.toThrow(/input_items_stock_not_negative/);
    const after = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
    });
    expect(after.status).toBe('TODO');
  });

  const entry = () => ({
    inputItemId: mine.item.id,
    type: 'IN' as const,
    reason: 'PURCHASE' as const,
    date: DAY,
    quantity: 1,
    unitCost: 1,
    totalCost: 1,
  });

  // Each entry: the rule, the constraint that must refuse, the forbidden write.
  it.each<[string, RegExp, () => Promise<unknown>]>([
    [
      'a purchase that takes stock out',
      /stock_movements_reason_of_type/,
      () =>
        prisma.stockMovement.create({
          data: {
            inputItemId: mine.item.id,
            type: 'OUT',
            reason: 'PURCHASE',
            date: DAY,
            quantity: 1,
            unitCost: 1,
            totalCost: 1,
          },
        }),
    ],
    [
      'a harvest put in stock without its lot',
      /stock_movements_harvest_with_lot/,
      () =>
        prisma.stockMovement.create({
          data: { ...entry(), reason: 'HARVEST' },
        }),
    ],
    [
      'a lot on a purchase',
      /stock_movements_harvest_with_lot/,
      async () => {
        const lot = await prisma.harvestLot.create({
          data: { ...mine.lot, lotCode: 'S1' },
        });
        return prisma.stockMovement.create({
          data: { ...entry(), harvestLotId: lot.id, harvestKg: 1 },
        });
      },
    ],
    [
      'manure without its herd',
      /stock_movements_manure_with_herd/,
      () =>
        prisma.stockMovement.create({ data: { ...entry(), reason: 'MANURE' } }),
    ],
    [
      "a task on another farm's parcel",
      /tasks_parcel_id_farm_id_fkey/,
      () =>
        prisma.task.create({
          data: {
            ...mine.task,
            parcelId: other.parcel.id,
            cropRotationId: null,
          },
        }),
    ],
    [
      "a task on another parcel's season",
      /tasks_crop_rotation_id_parcel_id_fkey/,
      () =>
        prisma.task.create({
          data: { ...mine.task, cropRotationId: other.season.id },
        }),
    ],
    [
      "a lot on another farm's parcel",
      /harvest_lots_parcel_id_farm_id_fkey/,
      () =>
        prisma.harvestLot.create({
          data: { ...other.lot, farmId: mine.farm.id, lotCode: 'X1' },
        }),
    ],
    [
      'a task without parcel nor herd',
      /tasks_one_target/,
      () =>
        prisma.task.create({
          data: { ...mine.task, parcelId: null, cropRotationId: null },
        }),
    ],
    [
      'feeding a parcel',
      /tasks_type_of_target/,
      () => prisma.task.create({ data: { ...mine.task, type: 'FEEDING' } }),
    ],
    [
      'an issue that ends before it starts',
      /crop_issues_dates_ordered/,
      () =>
        prisma.cropIssue.create({
          data: {
            parcelId: mine.parcel.id,
            kind: 'PEST',
            name: 'Pucerons',
            severity: 'LOW',
            observedOn: DAY,
            resolvedOn: new Date('2026-10-31'),
          },
        }),
    ],
    [
      'a treatment without DAR',
      /tasks_dar_required_for_treatment/,
      () =>
        prisma.task.create({ data: { ...mine.task, type: 'PHYTO_TREATMENT' } }),
    ],
    [
      'a negative DAR',
      /tasks_dar_not_negative/,
      () => prisma.task.create({ data: { ...mine.task, darDays: -1 } }),
    ],
    [
      'a completed treatment without DAR end date',
      /tasks_dar_end_date_once_treated/,
      () =>
        prisma.task.create({
          data: {
            ...mine.task,
            type: 'PHYTO_TREATMENT',
            darDays: 7,
            status: 'COMPLETED',
            completedAt: new Date(),
          },
        }),
    ],
    [
      'labor without its unit',
      /tasks_labor_complete/,
      () => prisma.task.create({ data: { ...mine.task, laborQuantity: 3 } }),
    ],
    [
      'a parcel without area',
      /parcels_area_positive/,
      () =>
        prisma.parcel.update({
          where: { id: mine.parcel.id },
          data: { areaHectares: 0 },
        }),
    ],
    [
      'two current seasons on a parcel',
      /crop_rotations_one_active_per_parcel/,
      () =>
        prisma.cropRotation.create({
          data: {
            parcelId: mine.parcel.id,
            cropId: mine.crop.id,
            season: '2027-2028',
            sowingDate: DAY,
          },
        }),
    ],
    [
      'an e-mail that is not normalized',
      /users_email_normalized/,
      () =>
        prisma.user.update({
          where: { id: mine.owner.id },
          data: { email: 'Manager@Ardi.test' },
        }),
    ],
    [
      'an e-mail used twice',
      /email/,
      () =>
        prisma.user.update({
          where: { id: mine.owner.id },
          data: { email: other.owner.email },
        }),
    ],
    [
      'an administrator with a farm',
      /users_admin_without_farm/,
      () =>
        prisma.user.update({
          where: { id: mine.owner.id },
          data: { role: 'ADMIN' },
        }),
    ],
    [
      'two lots with the same code',
      /lot_code/,
      () =>
        prisma.harvestLot.createMany({
          data: [
            { ...other.lot, lotCode: 'SAME' },
            { ...other.lot, lotCode: 'SAME' },
          ],
        }),
    ],
    [
      'a lot whose code is hard to read',
      /harvest_lots_code_format/,
      () =>
        prisma.harvestLot.create({
          data: { ...other.lot, lotCode: 'lot 1' },
        }),
    ],
    [
      'eggs that are given by a cow',
      /productions_fields_of_type/,
      () =>
        prisma.production.create({
          data: {
            herdId: mine.herd.id,
            animalId: mine.cow.id,
            type: 'EGG',
            date: DAY,
            quantity: 1,
            brokenEggs: 0,
          },
        }),
    ],
    [
      'the milk of a cow written twice on a day',
      /productions_one_per_animal_and_day/,
      () =>
        prisma.production.createMany({
          data: [12, 14].map((quantity) => ({
            herdId: mine.herd.id,
            animalId: mine.cow.id,
            type: 'MILK' as const,
            date: DAY,
            quantity,
          })),
        }),
    ],
    [
      'a cow that waits for two births',
      /breedings_one_open_per_mother/,
      () =>
        prisma.breeding.createMany({
          data: [1, 2].map(() => ({
            herdId: mine.herd.id,
            animalId: mine.cow.id,
            type: 'MATING' as const,
            date: DAY,
          })),
        }),
    ],
    [
      'a breeding that is over without its outcome',
      /breedings_closed_with_outcome/,
      () =>
        prisma.breeding.create({
          data: {
            herdId: mine.herd.id,
            animalId: mine.cow.id,
            type: 'MATING',
            date: DAY,
            closedOn: DAY,
          },
        }),
    ],
    [
      'a duration for a cleaning',
      /tasks_duration_of_treatment/,
      () =>
        prisma.task.create({
          data: {
            ...mine.task,
            type: 'CLEANING',
            parcelId: null,
            cropRotationId: null,
            herdId: mine.herd.id,
            durationDays: 2,
          },
        }),
    ],
    [
      'a price for an animal that died',
      /herd_movements_amount_of_trade/,
      () =>
        prisma.herdMovement.create({
          data: {
            herdId: mine.herd.id,
            type: 'DEATH',
            date: DAY,
            quantity: 1,
            amount: 10,
          },
        }),
    ],
    [
      'a lot of milk from the herd of another farm',
      /animal_lots_herd_id_farm_id_fkey/,
      () => createAnimalLot({ herdId: other.herd.id }),
    ],
    [
      'half an egg',
      /animal_lots_whole_eggs/,
      () => createAnimalLot({ type: 'EGG', quantity: 1.5 }),
    ],
    [
      'a lot of milk that ends before it starts',
      /animal_lots_days_ordered/,
      () => createAnimalLot({ lastDay: new Date('2026-10-01') }),
    ],
    [
      'deleting a parcel that has history',
      /parcel_id/,
      () => prisma.parcel.delete({ where: { id: mine.parcel.id } }),
    ],
  ])('refuses %s', async (_, constraint, write) => {
    await expect(write()).rejects.toThrow(constraint);
  });

  it('refuses a second pending invitation, but allows one after a refusal', async () => {
    const data = {
      farmId: mine.farm.id,
      inviterId: mine.owner.id,
      email: 'tech@ardi.test',
      expiresAt: new Date(),
    };
    const first = await prisma.invitation.create({ data });
    await expect(prisma.invitation.create({ data })).rejects.toThrow(/email/);
    await prisma.invitation.update({
      where: { id: first.id },
      data: { status: 'REJECTED', respondedAt: new Date() },
    });
    await expect(prisma.invitation.create({ data })).resolves.toMatchObject({
      status: 'PENDING',
    });
  });
});
