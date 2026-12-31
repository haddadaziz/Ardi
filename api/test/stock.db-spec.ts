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
import type { JournalDto, StockItemDetailDto } from '../src/stock/stock.dto.js';
import { verifyEmail } from './database/verify-email.js';

const UREA = {
  name: 'Urée 46 %',
  category: 'FERTILIZER',
  unit: 'KG',
  lowStockThreshold: 50,
};
const ENTRY = { quantity: 100, unitCost: 4, date: '2026-12-01' };
const DAY = '2026-12-20';
const NOBODY = '00000000-0000-4000-8000-000000000000';

describe('Stock', () => {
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
    method: 'get' | 'post' | 'patch' | 'delete',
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
        fullName: role === 'MANAGER' ? 'Salma Idrissi' : 'Youssef Amrani',
        email: `stock-user${++counter}@ardi.test`,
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

  async function createItem(
    manager: SessionDto,
    values: object = {},
  ): Promise<StockItemDetailDto> {
    const { body } = await call('post', 'stock/items', manager, {
      ...UREA,
      entry: ENTRY,
      ...values,
    }).expect(201);
    return body as StockItemDetailDto;
  }

  const move = (person: SessionDto, id: string, values: object) =>
    call('post', `stock/items/${id}/movements`, person, {
      date: DAY,
      ...values,
    });

  describe('items', () => {
    it('start with what is already in the store', async () => {
      const manager = await managerWithFarm();
      const item = await createItem(manager);
      expect(item).toMatchObject({
        ...UREA,
        quantity: 100,
        unitCost: 4,
        value: 400,
        status: 'OK',
        isArchived: false,
        isRemovable: true,
        undoableId: item.movements[0].id,
        movements: [
          {
            type: 'IN',
            reason: 'INITIAL',
            quantity: 100,
            totalCost: 400,
            date: '2026-12-01',
            recordedBy: 'Salma Idrissi',
          },
        ],
      });
    });

    it.each(['FEED', 'VETERINARY'])(
      'accept the category %s',
      async (category) => {
        const manager = await managerWithFarm();
        const item = await createItem(manager, { category, entry: null });
        expect(item).toMatchObject({ category, quantity: 0, status: 'OUT' });
      },
    );

    it('have a name of their own in the farm, whatever the case', async () => {
      const manager = await managerWithFarm();
      await createItem(manager);
      const other = await createItem(manager, { name: 'Ammonitrate' });
      const { body } = await call('post', 'stock/items', manager, {
        ...UREA,
        name: ' urée  46 % ',
      }).expect(409);
      expect(body.code).toBe('ITEM_NAME_TAKEN');
      await call('patch', `stock/items/${other.id}`, manager, {
        name: 'URÉE 46 %',
      }).expect(409);
      await createItem(await managerWithFarm());
    });

    it.each([
      ['a negative threshold', { lowStockThreshold: -1 }],
      ['an unknown category', { category: 'FUEL' }],
      [
        'a price with a tenth of centime',
        { entry: { ...ENTRY, unitCost: 1.234 } },
      ],
      ['a negative price', { entry: { ...ENTRY, unitCost: -1 } }],
      ['an empty entry', { entry: { ...ENTRY, quantity: 0 } }],
      ['a day to come', { entry: { ...ENTRY, date: '2999-01-01' } }],
    ])('refuse %s', async (_, values) => {
      const manager = await managerWithFarm();
      await call('post', 'stock/items', manager, {
        ...UREA,
        entry: ENTRY,
        ...values,
      }).expect(400);
    });

    it('raise the alert when the threshold changes, and keep their unit', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      const { body } = await call('patch', `stock/items/${id}`, manager, {
        lowStockThreshold: 150,
      }).expect(200);
      expect(body).toMatchObject({ status: 'LOW', quantity: 100 });
      await call('patch', `stock/items/${id}`, manager, { unit: 'BAG' }).expect(
        400,
      );
    });

    it('disappear only while nothing was taken', async () => {
      const manager = await managerWithFarm();
      const mistake = await createItem(manager);
      await call('delete', `stock/items/${mistake.id}`, manager).expect(204);
      await call('get', `stock/items/${mistake.id}`, manager).expect(404);

      const used = await createItem(manager);
      await move(manager, used.id, { reason: 'USE', quantity: 1 }).expect(201);
      const { body } = await call(
        'delete',
        `stock/items/${used.id}`,
        manager,
      ).expect(409);
      expect(body.code).toBe('ITEM_IN_USE');
    });

    it('do not change once archived, until they come back', async () => {
      const manager = await managerWithFarm();
      const { id, movements } = await createItem(manager);
      const path = `stock/items/${id}`;
      const { body } = await call('post', `${path}/archive`, manager).expect(
        200,
      );
      expect(body).toMatchObject({ isArchived: true, undoableId: null });
      const refused = await Promise.all([
        call('patch', path, manager, { name: 'Autre' }),
        move(manager, id, { reason: 'USE', quantity: 1 }),
        call('delete', `${path}/movements/${movements[0].id}`, manager),
      ]);
      expect(refused.map(({ body }) => body.code)).toEqual(
        Array(3).fill('ITEM_ARCHIVED'),
      );
      await call('post', `${path}/restore`, manager).expect(200);
      await move(manager, id, { reason: 'USE', quantity: 1 }).expect(201);
    });
  });

  describe('movements', () => {
    it('average the price of purchases and keep the one of each movement', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      await move(manager, id, {
        reason: 'PURCHASE',
        quantity: 50,
        unitCost: 7,
      }).expect(201);
      const { body } = await move(manager, id, {
        reason: 'USE',
        quantity: 120,
        notes: 'Bir Nord',
      }).expect(201);
      expect(body).toMatchObject({
        quantity: 30,
        unitCost: 5,
        value: 150,
        status: 'LOW',
        isRemovable: false,
      });
      expect(
        (body as StockItemDetailDto).movements.map(
          ({ type, reason, unitCost, totalCost }) => [
            type,
            reason,
            unitCost,
            totalCost,
          ],
        ),
      ).toEqual([
        ['OUT', 'USE', 5, 600],
        ['IN', 'PURCHASE', 7, 350],
        ['IN', 'INITIAL', 4, 400],
      ]);
    });

    it('never take more than there is', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      const { body } = await move(manager, id, {
        reason: 'LOSS',
        quantity: 100.001,
      }).expect(409);
      expect(body.code).toBe('NOT_ENOUGH_STOCK');
      const { body: item } = await call('get', `stock/items/${id}`, manager);
      expect(item).toMatchObject({ quantity: 100 });
      expect(item.movements).toHaveLength(1);
    });

    it('follow each other when they come at the same time', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      const answers = await Promise.all(
        Array.from({ length: 5 }, () =>
          move(manager, id, { reason: 'USE', quantity: 30 }),
        ),
      );
      const statuses = answers.map(({ status }) => status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(3);
      expect(statuses.filter((status) => status === 409)).toHaveLength(2);
      const { body } = await call('get', `stock/items/${id}`, manager);
      expect(body.quantity).toBe(10);
    });

    it('write the gap found by a count, in both directions', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      const less = await move(manager, id, { reason: 'COUNT', quantity: 92.5 });
      expect(less.body).toMatchObject({ quantity: 92.5, unitCost: 4 });
      expect(less.body.movements[0]).toMatchObject({
        type: 'OUT',
        quantity: 7.5,
        totalCost: 30,
      });
      const more = await move(manager, id, { reason: 'COUNT', quantity: 95 });
      expect(more.body.movements[0]).toMatchObject({
        type: 'IN',
        quantity: 2.5,
      });
      expect(more.body.unitCost).toBe(4);
      const same = await move(manager, id, {
        reason: 'COUNT',
        quantity: 95,
      }).expect(400);
      expect(same.body.fields[0].rules).toEqual(['isDifferent']);
      const none = await move(manager, id, { reason: 'COUNT', quantity: 0 });
      expect(none.body).toMatchObject({ quantity: 0, status: 'OUT' });
    });

    it.each([
      ['a purchase without a price', { reason: 'PURCHASE', quantity: 5 }],
      ['a use with a price', { reason: 'USE', quantity: 5, unitCost: 2 }],
      ['an empty use', { reason: 'USE', quantity: 0 }],
      ['a second initial stock', { reason: 'INITIAL', quantity: 5 }],
      ['a day to come', { reason: 'USE', quantity: 5, date: '2999-01-01' }],
    ])('refuse %s', async (_, values) => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      await move(manager, id, values).expect(400);
    });

    it('are taken back from the last one, with the price before it', async () => {
      const manager = await managerWithFarm();
      const { id, movements } = await createItem(manager);
      const { body } = await move(manager, id, {
        reason: 'PURCHASE',
        quantity: 50,
        unitCost: 7,
      });
      const path = `stock/items/${id}/movements`;
      const locked = await call(
        'delete',
        `${path}/${movements[0].id}`,
        manager,
      ).expect(409);
      expect(locked.body.code).toBe('STOCK_MOVEMENT_LOCKED');
      const undone = await call(
        'delete',
        `${path}/${body.undoableId}`,
        manager,
      ).expect(200);
      expect(undone.body).toMatchObject({ quantity: 100, unitCost: 4 });
      await call('delete', `${path}/${body.undoableId}`, manager).expect(404);
    });

    it('follow the days, and the last one recorded is the one taken back', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      const dates = async (days: string[]) => {
        let last = {} as StockItemDetailDto;
        for (const date of days) {
          const { body } = await move(manager, id, {
            reason: 'USE',
            quantity: 1,
            date,
          }).expect(201);
          last = body as StockItemDetailDto;
        }
        return last;
      };
      const item = await dates(['2026-12-20', '2026-12-10']);
      expect(item.movements.map(({ date }) => date)).toEqual([
        '2026-12-20',
        '2026-12-10',
        '2026-12-01',
      ]);
      const [newest, lastRecorded] = item.movements;
      expect(item.undoableId).toBe(lastRecorded.id);
      const path = `stock/items/${id}/movements`;
      await call('delete', `${path}/${newest.id}`, manager).expect(409);
      const { body } = await call(
        'delete',
        `${path}/${lastRecorded.id}`,
        manager,
      ).expect(200);
      expect(body).toMatchObject({ quantity: 99, undoableId: newest.id });
    });
  });

  describe('journal', () => {
    it('shows every item, a page at a time', async () => {
      const manager = await managerWithFarm();
      const urea = await createItem(manager);
      await createItem(manager, { name: 'Orge', category: 'FEED' });
      for (let n = 0; n < 50; n++) {
        await move(manager, urea.id, { reason: 'USE', quantity: 1 });
      }
      const first = await call('get', 'stock/movements', manager).expect(200);
      const page = first.body as JournalDto;
      expect(page.movements).toHaveLength(50);
      expect(page.movements[0]).toMatchObject({
        itemId: urea.id,
        itemName: UREA.name,
        unit: 'KG',
      });
      const { body } = await call(
        'get',
        `stock/movements?before=${page.next}`,
        manager,
      ).expect(200);
      expect(body.next).toBeNull();
      expect(
        (body as JournalDto).movements.map(({ itemName }) => itemName),
      ).toEqual(['Orge', UREA.name]);
      await call('get', 'stock/movements?before=x', manager).expect(400);
    });

    it('follows the days from one page to the next', async () => {
      const manager = await managerWithFarm();
      const { id } = await createItem(manager);
      // Recorded in disorder, with several movements on each day.
      for (let n = 0; n < 54; n++) {
        const day = String(2 + ((n * 5) % 9)).padStart(2, '0');
        await move(manager, id, {
          reason: 'USE',
          quantity: 1,
          date: `2026-12-${day}`,
          notes: `n${n}`,
        }).expect(201);
      }
      const read = async (query = '') => {
        const { body } = await call('get', `stock/movements${query}`, manager);
        return body as JournalDto;
      };
      const first = await read();
      const second = await read(`?before=${first.next}`);
      expect(second.next).toBeNull();
      const all = [...first.movements, ...second.movements];
      expect(new Set(all.map((movement) => movement.id)).size).toBe(55);
      const days = all.map(({ date }) => date);
      expect(days).toEqual([...days].sort().reverse());
      expect(all.slice(0, 2).map(({ notes }) => notes)).toEqual(['n52', 'n43']);
    });
  });

  describe('rights', () => {
    it('let a technician use the stock, without its prices', async () => {
      const manager = await managerWithFarm();
      const technician = await technicianOf(manager);
      const { id, movements } = await createItem(manager);
      const { body } = await move(technician, id, {
        reason: 'USE',
        quantity: 10,
      }).expect(201);
      expect(body).toMatchObject({ quantity: 90, unitCost: null, value: null });
      expect(body.movements[0]).toMatchObject({
        recordedBy: 'Youssef Amrani',
        unitCost: null,
        totalCost: null,
      });
      const { body: items } = await call('get', 'stock/items', technician);
      expect(items[0]).toMatchObject({ unitCost: null, value: null });
      const { body: journal } = await call(
        'get',
        'stock/movements',
        technician,
      );
      expect(journal.movements[0]).toMatchObject({ totalCost: null });

      const path = `stock/items/${id}`;
      const refused = await Promise.all([
        move(technician, id, { reason: 'PURCHASE', quantity: 5, unitCost: 1 }),
        move(technician, id, { reason: 'COUNT', quantity: 5 }),
        call('post', 'stock/items', technician, { ...UREA, name: 'Autre' }),
        call('patch', path, technician, { name: 'Autre' }),
        call('post', `${path}/archive`, technician),
        call('post', `${path}/restore`, technician),
        call('delete', path, technician),
        call('delete', `${path}/movements/${movements[0].id}`, technician),
      ]);
      expect(refused.map(({ status }) => status)).toEqual(Array(8).fill(403));
    });

    it('hide the stock of another farm', async () => {
      const { id, movements } = await createItem(await managerWithFarm());
      const stranger = await managerWithFarm();
      const path = `stock/items/${id}`;
      const answers = await Promise.all([
        call('get', path, stranger),
        call('patch', path, stranger, { name: 'Autre' }),
        call('post', `${path}/archive`, stranger),
        call('post', `${path}/restore`, stranger),
        call('delete', path, stranger),
        move(stranger, id, { reason: 'USE', quantity: 1 }),
        call('delete', `${path}/movements/${movements[0].id}`, stranger),
        call('get', `stock/items/${NOBODY}`, stranger),
      ]);
      expect(answers.map(({ status }) => status)).toEqual(Array(8).fill(404));
      const { body: items } = await call('get', 'stock/items', stranger);
      expect(items).toEqual([]);
      const { body: journal } = await call('get', 'stock/movements', stranger);
      expect(journal).toEqual({ movements: [], next: null });
    });

    it('need a farm', async () => {
      const { body } = await call(
        'get',
        'stock/items',
        await register('MANAGER'),
      ).expect(403);
      expect(body.code).toBe('NO_FARM');
    });
  });
});
