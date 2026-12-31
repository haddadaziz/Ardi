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
import { MAX_INVITATIONS } from '../src/invitations/invitation-throttler.guard.js';
import {
  INVITATION_LIFETIME,
  MAIL_INTERVAL,
} from '../src/invitations/invitations.service.js';
import { type Mail, MailService } from '../src/mail/mail.service.js';
import { verifyEmail } from './database/verify-email.js';

const FARM = {
  name: 'Domaine Idrissi',
  region: 'SOUSS_MASSA',
  type: 'INDIVIDUAL',
};

describe('Farms and invitations', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;
  const send = vi.fn<(mail: Mail) => Promise<void>>().mockResolvedValue();

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(MailService)
      .useValue({ send })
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

  async function register(role: UserRole, email?: string): Promise<SessionDto> {
    const { body } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Salma Idrissi',
        email: email ?? `farm-user${++counter}@ardi.test`,
        password: 'olives-et-soleil',
        role,
      })
      .expect(201);
    await verifyEmail(app, body as SessionDto);
    return body as SessionDto;
  }

  async function managerWithFarm(values: object = {}): Promise<SessionDto> {
    const manager = await register('MANAGER');
    await call('post', 'farms', manager, { ...FARM, ...values }).expect(201);
    return manager;
  }

  async function invite(manager: SessionDto, email: string): Promise<string> {
    const { body } = await call('post', 'invitations', manager, {
      email,
    }).expect(201);
    return body.id as string;
  }

  const membersOf = async (user: SessionDto): Promise<string[]> => {
    const { body } = await call('get', 'farms/mine/members', user).expect(200);
    return (body as { id: string }[]).map(({ id }) => id);
  };

  describe('farm', () => {
    it('belongs to its manager as soon as it is created', async () => {
      const manager = await register('MANAGER');
      const { body } = await call('post', 'farms', manager, {
        ...FARM,
        name: '  Domaine   Idrissi ',
      }).expect(201);
      expect(body).toMatchObject({ ...FARM, description: null });

      const { body: mine } = await call('get', 'farms/mine', manager);
      expect(mine).toEqual(body);
      expect(await membersOf(manager)).toEqual([manager.user.id]);
    });

    it('is unique for a manager, even if the form is sent twice', async () => {
      const manager = await register('MANAGER');
      const answers = await Promise.all([
        call('post', 'farms', manager, FARM),
        call('post', 'farms', manager, FARM),
      ]);
      const statuses = answers.map(({ status }) => status);
      expect(statuses).toContain(201);
      expect(statuses).toContain(409);
      const { body } = await call('post', 'farms', manager, FARM).expect(409);
      expect(body.code).toBe('FARM_ALREADY_CREATED');
    });

    it.each([
      ['an empty name', { name: '  ' }, 'name'],
      ['an unknown region', { region: 'Atlantide' }, 'region'],
      ['an unknown type', { type: 'OTHER' }, 'type'],
      ['a long description', { description: 'a'.repeat(201) }, 'description'],
      ['an owner chosen by the user', { ownerId: 'x' }, 'ownerId'],
    ])('refuses %s', async (_, values, field) => {
      const manager = await register('MANAGER');
      const { body } = await call('post', 'farms', manager, {
        ...FARM,
        ...values,
      }).expect(400);
      expect(body.fields.map((f: { field: string }) => f.field)).toEqual([
        field,
      ]);
    });

    it('is changed by its manager, one field at a time', async () => {
      const manager = await managerWithFarm({ description: 'Oliviers' });
      const { body } = await call('patch', 'farms/mine', manager, {
        type: 'COOPERATIVE',
        description: null,
      }).expect(200);
      expect(body).toMatchObject({
        ...FARM,
        type: 'COOPERATIVE',
        description: null,
      });
      await call('patch', 'farms/mine', manager, { name: null }).expect(400);

      const { body: numbered } = await call('patch', 'farms/mine', manager, {
        nationalId: ' MA  1234 ',
      }).expect(200);
      expect(numbered).toMatchObject({
        nationalId: 'MA 1234',
        type: 'COOPERATIVE',
      });
      const { body: cleared } = await call('patch', 'farms/mine', manager, {
        nationalId: '',
      }).expect(200);
      expect(cleared.nationalId).toBeNull();
    });

    it('is outlined when it is created or later, with an area that Ardi calculates', async () => {
      const [w, s, e, n] = [-9.236, 32.3, -9.234, 32.3018];
      const outline = {
        type: 'Polygon',
        coordinates: [
          [
            [w, s],
            [e, s],
            [e, n],
            [w, n],
            [w, s],
          ],
        ],
      };
      const outlined = await managerWithFarm({ outline });
      const { body: created } = await call('get', 'farms/mine', outlined);
      expect(created.outline).toEqual(outline);
      expect(created.areaHectares).toBeCloseTo(3.76, 1);

      const manager = await managerWithFarm();
      const { body: before } = await call('get', 'farms/mine', manager);
      expect(before).toMatchObject({ outline: null, areaHectares: null });
      await call('patch', 'farms/mine', manager, { outline }).expect(200);
      // Another change leaves the outline as it is.
      const { body: after } = await call('patch', 'farms/mine', manager, {
        name: 'Domaine du puits',
      }).expect(200);
      expect(after).toMatchObject({
        outline,
        areaHectares: created.areaHectares,
      });

      for (const refused of [null, { type: 'Point', coordinates: [w, s] }]) {
        const { body } = await call('patch', 'farms/mine', manager, {
          outline: refused,
        }).expect(400);
        expect(body.fields[0].field).toBe('outline');
      }
      await call('patch', 'farms/mine', manager, { areaHectares: 5 }).expect(
        400,
      );
    });

    it('is out of reach without a farm', async () => {
      const technician = await register('TECHNICIAN');
      await call('post', 'farms', technician, FARM).expect(403);
      for (const user of [technician, await register('MANAGER')]) {
        const { body } = await call('get', 'farms/mine', user).expect(403);
        expect(body.code).toBe('NO_FARM');
        await call('get', 'farms/mine/members', user).expect(403);
      }
    });
  });

  describe('invitation', () => {
    it('is accepted by the technician, who joins the farm', async () => {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const id = await invite(
        manager,
        ` ${technician.user.email.toUpperCase()} `,
      );

      const { body: received } = await call(
        'get',
        'invitations/received',
        technician,
      ).expect(200);
      expect(received).toEqual([
        {
          id,
          inviterName: 'Salma Idrissi',
          farm: { ...FARM, description: null },
          createdAt: expect.any(String),
          expiresAt: expect.any(String),
        },
      ]);

      await call('post', `invitations/${id}/accept`, technician).expect(204);
      expect(await membersOf(technician)).toEqual([
        manager.user.id,
        technician.user.id,
      ]);
      const { body: sent } = await call('get', 'invitations', manager);
      expect(sent).toMatchObject([
        { id, status: 'ACCEPTED', respondedAt: expect.any(String) },
      ]);
      // A technician reads the farm without changing it.
      await call('get', 'farms/mine', technician).expect(200);
      await call('patch', 'farms/mine', technician, {
        name: 'Mon domaine',
      }).expect(403);
      await call('post', 'invitations', technician, {
        email: 'someone@ardi.test',
      }).expect(403);
    });

    it('waits for a technician who signs up later', async () => {
      const manager = await managerWithFarm();
      const id = await invite(manager, 'later@ardi.test');
      const technician = await register('TECHNICIAN', 'later@ardi.test');
      await call('post', `invitations/${id}/accept`, technician).expect(204);
      expect(await membersOf(manager)).toContain(technician.user.id);
    });

    describe('e-mail', () => {
      const mailsTo = (address: string) =>
        send.mock.calls
          .map(([mail]) => mail)
          .filter(
            ({ to, subject }) => to === address && /invite/.test(subject),
          );
      const sentBy = async (manager: SessionDto) =>
        (await call('get', 'invitations', manager)).body as {
          mailedAt: string | null;
        }[];

      it('leads to the sign-up page, or to the login page with an account', async () => {
        const manager = await managerWithFarm({ name: 'Domaine <b>Atlas</b>' });
        await invite(manager, 'new+one@ardi.test');
        const [mail] = mailsTo('new+one@ardi.test');
        expect(mail.text).toContain('Salma Idrissi');
        expect(mail.text).toContain(
          'http://localhost:3000/inscription?email=new%2Bone%40ardi.test',
        );
        expect(mail.html).not.toContain('<b>Atlas');

        const { user } = await register('TECHNICIAN');
        await invite(manager, user.email);
        expect(mailsTo(user.email)[0].text).toContain(
          'http://localhost:3000/connexion',
        );
        expect((await sentBy(manager)).every(({ mailedAt }) => mailedAt)).toBe(
          true,
        );
      });

      it('leaves the invitation in place when it cannot be sent', async () => {
        const manager = await managerWithFarm();
        send.mockRejectedValueOnce(new Error('offline'));
        const id = await invite(manager, 'offline@ardi.test');
        expect(await sentBy(manager)).toMatchObject([{ id, mailedAt: null }]);

        send.mockRejectedValueOnce(new Error('offline'));
        const { body } = await call(
          'post',
          `invitations/${id}/send`,
          manager,
        ).expect(503);
        expect(body.code).toBe('MAIL_UNAVAILABLE');
        await call('post', `invitations/${id}/send`, manager).expect(204);
        expect(await sentBy(manager)).toMatchObject([
          { id, mailedAt: expect.any(String) },
        ]);
      });

      it('is sent again after ten minutes, and never for a closed invitation', async () => {
        const manager = await managerWithFarm();
        const email = 'again@ardi.test';
        const id = await invite(manager, email);
        const sendAgain = () => call('post', `invitations/${id}/send`, manager);
        await sendAgain().expect(204);
        expect(mailsTo(email)).toHaveLength(1);
        await prisma.invitation.update({
          where: { id },
          data: { mailedAt: new Date(Date.now() - MAIL_INTERVAL - 1000) },
        });
        await Promise.all([sendAgain(), sendAgain()]);
        expect(mailsTo(email)).toHaveLength(2);

        await call(
          'post',
          `invitations/${id}/send`,
          await managerWithFarm(),
        ).expect(404);
        await prisma.invitation.update({
          where: { id },
          data: { expiresAt: new Date() },
        });
        await sendAgain().expect(404);
      });

      it('waits until the manager has confirmed their own address', async () => {
        const manager = await managerWithFarm();
        const confirm = (emailVerifiedAt: Date | null) =>
          prisma.user.update({
            where: { id: manager.user.id },
            data: { emailVerifiedAt },
          });
        await confirm(null);
        const id = await invite(manager, 'unknown-sender@ardi.test');
        expect(mailsTo('unknown-sender@ardi.test')).toEqual([]);
        const { body } = await call(
          'post',
          `invitations/${id}/send`,
          manager,
        ).expect(403);
        expect(body.code).toBe('EMAIL_NOT_VERIFIED');
        await confirm(new Date());
        await call('post', `invitations/${id}/send`, manager).expect(204);
        expect(mailsTo('unknown-sender@ardi.test')).toHaveLength(1);
      });

      it('cannot be used to write to a crowd', async () => {
        const manager = await managerWithFarm();
        for (let n = 0; n < MAX_INVITATIONS; n++) {
          await invite(manager, `crowd${n}@ardi.test`);
        }
        const { body } = await call('post', 'invitations', manager, {
          email: 'crowd@ardi.test',
        }).expect(429);
        expect(body.code).toBe('TOO_MANY_INVITATIONS');
        await invite(await managerWithFarm(), 'crowd@ardi.test');
      });
    });

    it('can be sent again after a refusal, but not while it is pending', async () => {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const { email } = technician.user;
      const id = await invite(manager, email);
      const { body } = await call('post', 'invitations', manager, {
        email,
      }).expect(409);
      expect(body.code).toBe('ALREADY_INVITED');

      await call('post', `invitations/${id}/reject`, technician).expect(204);
      await call('post', `invitations/${id}/accept`, technician).expect(404);
      expect(await membersOf(manager)).toEqual([manager.user.id]);
      await invite(manager, email);
    });

    it('is refused for a member, a manager or a technician of another farm', async () => {
      const [manager, other] = [
        await managerWithFarm(),
        await managerWithFarm(),
      ];
      const technician = await register('TECHNICIAN');
      const id = await invite(other, technician.user.email);
      await call('post', `invitations/${id}/accept`, technician).expect(204);

      const codeFor = async (sender: SessionDto, { user }: SessionDto) => {
        const { body } = await call('post', 'invitations', sender, {
          email: user.email,
        }).expect(409);
        return body.code as string;
      };
      expect(await codeFor(other, technician)).toBe('ALREADY_MEMBER');
      expect(await codeFor(manager, manager)).toBe('ALREADY_MEMBER');
      expect(await codeFor(manager, technician)).toBe('INVITEE_UNAVAILABLE');
      expect(await codeFor(manager, other)).toBe('INVITEE_UNAVAILABLE');
    });

    it('lets a technician join a single farm, even with two answers at once', async () => {
      const managers = [await managerWithFarm(), await managerWithFarm()];
      const technician = await register('TECHNICIAN');
      const ids = await Promise.all(
        managers.map((manager) => invite(manager, technician.user.email)),
      );
      const answers = await Promise.all(
        ids.map((id) => call('post', `invitations/${id}/accept`, technician)),
      );
      const statuses = answers.map(({ status }) => status);
      expect(statuses).toContain(204);
      expect(statuses.some((status) => [404, 409].includes(status))).toBe(true);

      const teams = await Promise.all(managers.map(membersOf));
      const joined = teams.filter((ids) => ids.includes(technician.user.id));
      expect(joined).toHaveLength(1);
      const { body } = await call('get', 'invitations/received', technician);
      expect(body).toEqual([]);
    });

    it('is cancelled by its farm while it is pending', async () => {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const id = await invite(manager, technician.user.email);
      await call('delete', `invitations/${id}`, manager).expect(204);
      await call('delete', `invitations/${id}`, manager).expect(404);
      await call('post', `invitations/${id}/accept`, technician).expect(404);
    });

    it('expires after 14 days, and can then be sent again', async () => {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const { email } = technician.user;
      const id = await invite(manager, email);
      const age = async (milliseconds: number) =>
        prisma.invitation.update({
          where: { id },
          data: { expiresAt: new Date(Date.now() + milliseconds) },
        });
      const { body: sent } = await call('get', 'invitations', manager);
      expect(
        Date.parse(sent[0].expiresAt) - Date.parse(sent[0].createdAt),
      ).toBeCloseTo(INVITATION_LIFETIME, -4);
      expect(sent[0].isExpired).toBe(false);

      await age(-1000);
      const { body: old } = await call('get', 'invitations', manager);
      expect(old).toMatchObject([{ id, status: 'PENDING', isExpired: true }]);
      const { body } = await call('get', 'invitations/received', technician);
      expect(body).toEqual([]);
      for (const answer of ['accept', 'reject']) {
        await call('post', `invitations/${id}/${answer}`, technician).expect(
          404,
        );
      }

      const renewed = await invite(manager, email);
      const { body: list } = await call('get', 'invitations', manager);
      expect(list).toMatchObject([{ id: renewed, isExpired: false }]);
      await call('post', `invitations/${renewed}/accept`, technician).expect(
        204,
      );
    });

    it('waits until the technician has confirmed their address', async () => {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const id = await invite(manager, technician.user.email);
      await prisma.user.update({
        where: { id: technician.user.id },
        data: { emailVerifiedAt: null },
      });
      const { body } = await call(
        'get',
        'invitations/received',
        technician,
      ).expect(403);
      expect(body.code).toBe('EMAIL_NOT_VERIFIED');
      for (const answer of ['accept', 'reject']) {
        await call('post', `invitations/${id}/${answer}`, technician).expect(
          403,
        );
      }
      await verifyEmail(app, technician);
      await call('post', `invitations/${id}/accept`, technician).expect(204);
    });

    it('requires a farm and a valid e-mail', async () => {
      await call('post', 'invitations', await register('MANAGER'), {
        email: 'someone@ardi.test',
      }).expect(403);
      await call('post', 'invitations', await managerWithFarm(), {
        email: 'someone',
      }).expect(400);
    });
  });

  describe('team', () => {
    async function farmWithTechnician() {
      const manager = await managerWithFarm();
      const technician = await register('TECHNICIAN');
      const join = async () => {
        const id = await invite(manager, technician.user.email);
        await call('post', `invitations/${id}/accept`, technician).expect(204);
      };
      await join();
      const farm = await prisma.farm.findUniqueOrThrow({
        where: { ownerId: manager.user.id },
      });
      const herd = await prisma.herd.create({
        data: {
          farmId: farm.id,
          name: 'Brebis',
          species: 'SHEEP',
          tracking: 'BATCH',
        },
      });
      const createTask = (status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED') =>
        prisma.task.create({
          data: {
            farmId: farm.id,
            herdId: herd.id,
            assignedToId: technician.user.id,
            title: 'Nettoyer',
            type: 'OTHER',
            scheduledDate: new Date('2026-12-01'),
            status,
            completedAt: status === 'COMPLETED' ? new Date() : null,
          },
        });
      return { manager, technician, join, createTask };
    }
    const assigneeOf = async ({ id }: { id: string }) =>
      (await prisma.task.findUniqueOrThrow({ where: { id } })).assignedToId;

    it.each(['removed by the manager', 'who leaves'])(
      'loses a technician %s, with their open tasks',
      async (way) => {
        const { manager, technician, join, createTask } =
          await farmWithTechnician();
        const [todo, started, done] = [
          await createTask('TODO'),
          await createTask('IN_PROGRESS'),
          await createTask('COMPLETED'),
        ];
        await (
          way === 'who leaves'
            ? call('post', 'farms/mine/leave', technician)
            : call(
                'delete',
                `farms/mine/members/${technician.user.id}`,
                manager,
              )
        ).expect(204);

        expect(await membersOf(manager)).toEqual([manager.user.id]);
        const { body } = await call('get', 'tasks', technician).expect(403);
        expect(body.code).toBe('NO_FARM');
        expect(await assigneeOf(todo)).toBe(manager.user.id);
        expect(await assigneeOf(started)).toBe(manager.user.id);
        expect(await assigneeOf(done)).toBe(technician.user.id);

        // Opened again, a finished task goes to someone who is still there.
        await call('post', `tasks/${done.id}/reopen`, manager).expect(200);
        expect(await assigneeOf(done)).toBe(manager.user.id);
        await join();
        expect(await membersOf(manager)).toContain(technician.user.id);
      },
    );

    it('keeps its manager, and the technicians of the other farms', async () => {
      const { manager, technician } = await farmWithTechnician();
      const stranger = await managerWithFarm();
      const remove = (user: SessionDto, { user: { id } }: SessionDto) =>
        call('delete', `farms/mine/members/${id}`, user);
      const { body } = await remove(stranger, technician).expect(404);
      expect(body.code).toBe('MEMBER_NOT_FOUND');
      await remove(manager, manager).expect(404);
      await remove(technician, manager).expect(403);
      await call('post', 'farms/mine/leave', manager).expect(403);
      expect(await membersOf(manager)).toHaveLength(2);
    });
  });

  it('keeps farms apart', async () => {
    const [manager, stranger] = [
      await managerWithFarm(),
      await managerWithFarm({ name: 'Autre domaine' }),
    ];
    const technician = await register('TECHNICIAN');
    const intruder = await register('TECHNICIAN');
    const id = await invite(manager, technician.user.email);

    const { body: sent } = await call('get', 'invitations', stranger);
    expect(sent).toEqual([]);
    await call('delete', `invitations/${id}`, stranger).expect(404);

    const { body } = await call('get', 'invitations/received', intruder);
    expect(body).toEqual([]);
    await call('post', `invitations/${id}/accept`, intruder).expect(404);
    await call('post', `invitations/${id}/reject`, intruder).expect(404);

    await call('patch', 'farms/mine', stranger, { name: 'Renommé' });
    const { body: farm } = await call('get', 'farms/mine', manager);
    expect(farm.name).toBe(FARM.name);
    expect(await membersOf(stranger)).toEqual([stranger.user.id]);
  });
});
