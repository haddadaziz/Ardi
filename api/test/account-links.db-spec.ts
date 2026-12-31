import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { createAdmin } from '../src/admin/create-admin.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { LINK_INTERVAL, LINKS } from '../src/auth/account-links.service.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { type Mail, MailService } from '../src/mail/mail.service.js';

const PASSWORD = 'olives-et-soleil';
const NEW_PASSWORD = 'amandes-et-pluie';

describe('Links sent by e-mail', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;
  const send = vi.fn<(mail: Mail) => Promise<void>>();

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

  beforeEach(() => {
    send.mockReset().mockResolvedValue();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const post = (path: string, body: object = {}, token = '') =>
    request(app.getHttpServer())
      .post(`/api/auth/${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  function travel(milliseconds: number) {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + milliseconds });
  }

  const mailsTo = (email: string, path = '') =>
    send.mock.calls
      .map(([mail]) => mail)
      .filter(({ to, text }) => to === email && text.includes(path));

  /** The e-mails leave after the answer: waits for the one with this number. */
  async function linkTo(email: string, path: string, position = 1) {
    await vi.waitFor(() => expect(mailsTo(email, path)).toHaveLength(position));
    const { text } = mailsTo(email, path)[position - 1];
    const url = new URL(/http\S+/.exec(text)![0]);
    expect(url.origin + url.pathname).toBe(`http://localhost:3000${path}`);
    return url.searchParams.get('jeton')!;
  }

  const verifyPath = LINKS.EMAIL_VERIFICATION.path;
  const resetPath = LINKS.PASSWORD_RESET.path;

  async function register(): Promise<SessionDto & { token: string }> {
    const { body } = await post('register', {
      fullName: 'Salma Idrissi',
      email: `link${++counter}@ardi.test`,
      password: PASSWORD,
      role: 'MANAGER',
    }).expect(201);
    const session = body as SessionDto;
    const token = await linkTo(session.user.email, verifyPath);
    return Object.assign(session, { token });
  }

  const isVerified = async (session: SessionDto) => {
    const { body } = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    return body.isEmailVerified as boolean;
  };

  describe('e-mail confirmation', () => {
    it('works once, and only for the right kind of link', async () => {
      const session = await register();
      expect(await isVerified(session)).toBe(false);
      const { token } = session;
      await post('reset-password', { token, password: PASSWORD }).expect(410);
      await post('verify-email', { token }).expect(204);
      expect(await isVerified(session)).toBe(true);
      const { body } = await post('verify-email', { token }).expect(410);
      expect(body.code).toBe('LINK_EXPIRED');
    });

    it('stores no token that could be used', async () => {
      const { user, token } = await register();
      const stored = await prisma.accountToken.findFirstOrThrow({
        where: { userId: user.id },
      });
      expect(JSON.stringify(stored)).not.toContain(token);
    });

    it('expires after 24 hours', async () => {
      const session = await register();
      travel(LINKS.EMAIL_VERIFICATION.lifetime + 1000);
      await post('verify-email', { token: session.token }).expect(410);
      vi.useRealTimers();
      expect(await isVerified(session)).toBe(false);
    });

    it('sends another link after a minute, which replaces the first', async () => {
      const { user, accessToken, token } = await register();
      await post('verify-email/send', {}, accessToken).expect(204);
      expect(mailsTo(user.email)).toHaveLength(1);

      travel(LINK_INTERVAL + 1000);
      await post('verify-email/send', {}, accessToken).expect(204);
      const next = await linkTo(user.email, verifyPath, 2);
      await post('verify-email', { token }).expect(410);
      await post('verify-email', { token: next }).expect(204);
      travel(LINK_INTERVAL + 1000);
      await post('verify-email/send', {}, accessToken).expect(204);
      expect(mailsTo(user.email)).toHaveLength(2);
      await post('verify-email/send').expect(401);
    });

    it('does not stop a sign-up when the e-mail service is down', async () => {
      send.mockRejectedValue(new Error('down'));
      const email = `link${++counter}@ardi.test`;
      const { body: session } = await post('register', {
        fullName: 'Salma Idrissi',
        email,
        password: PASSWORD,
        role: 'TECHNICIAN',
      }).expect(201);
      await vi.waitFor(async () =>
        expect(
          await prisma.accountToken.count({
            where: { userId: session.user.id },
          }),
        ).toBe(0),
      );
      const { body } = await post(
        'verify-email/send',
        {},
        session.accessToken,
      ).expect(503);
      expect(body.code).toBe('MAIL_UNAVAILABLE');

      // Nothing arrived, so there is no delay before the next try.
      send.mockReset().mockResolvedValue();
      await post('verify-email/send', {}, session.accessToken).expect(204);
      await linkTo(email, verifyPath);
    });
  });

  describe('account page', () => {
    it('changes the name', async () => {
      const { accessToken } = await register();
      const rename = (fullName: string) =>
        request(app.getHttpServer())
          .patch('/api/auth/me')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ fullName });
      const { body } = await rename('  Salma  Alaoui ').expect(200);
      expect(body.fullName).toBe('Salma Alaoui');
      await rename('S').expect(400);
    });

    it('changes the password with the current one, and closes the other devices', async () => {
      const { user, accessToken, refreshToken } = await register();
      const change = (currentPassword: string, password = NEW_PASSWORD) =>
        post('change-password', { currentPassword, password }, accessToken);
      const { body: refused } = await change('un-autre').expect(400);
      expect(refused.fields[0].field).toBe('currentPassword');
      await change(PASSWORD, 'court').expect(400);
      await post('change-password', {
        currentPassword: PASSWORD,
        password: NEW_PASSWORD,
      }).expect(401);

      const { body: session } = await change(PASSWORD).expect(200);
      await post('refresh', { refreshToken }).expect(401);
      await post('refresh', { refreshToken: session.refreshToken }).expect(200);
      const { email } = user;
      await post('login', { email, password: PASSWORD }).expect(401);
      await post('login', { email, password: NEW_PASSWORD }).expect(200);
      await vi.waitFor(() =>
        expect(mailsTo(email, 'vient d’être changé')).toHaveLength(1),
      );
    });

    it('stops whoever tries passwords', async () => {
      const { accessToken } = await register();
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        const { status } = await post(
          'change-password',
          { currentPassword: 'devine', password: NEW_PASSWORD },
          accessToken,
        );
        statuses.push(status);
      }
      expect(statuses).toEqual([...Array<number>(10).fill(400), 429]);
    });
  });

  describe('forgotten password', () => {
    it('changes the password, closes the sessions and confirms the address', async () => {
      const session = await register();
      const { email } = session.user;
      await post('forgot-password', {
        email: ` ${email.toUpperCase()}`,
      }).expect(204);
      const token = await linkTo(email, resetPath);
      await post('verify-email', { token }).expect(410);
      const { body } = await post('reset-password', {
        token,
        password: 'court',
      }).expect(400);
      expect(body.fields[0].field).toBe('password');

      await post('reset-password', { token, password: NEW_PASSWORD }).expect(
        204,
      );
      const { refreshToken } = session;
      await post('refresh', { refreshToken }).expect(401);
      await post('login', { email, password: PASSWORD }).expect(401);
      await post('login', { email, password: NEW_PASSWORD }).expect(200);
      expect(await isVerified(session)).toBe(true);
      await post('reset-password', { token, password: PASSWORD }).expect(410);
      await vi.waitFor(() =>
        expect(mailsTo(email, 'vient d’être changé')).toHaveLength(1),
      );
    });

    it('is used once, even by two requests at the same time', async () => {
      const { user } = await register();
      await post('forgot-password', { email: user.email }).expect(204);
      const token = await linkTo(user.email, resetPath);
      const answers = await Promise.all(
        [PASSWORD, NEW_PASSWORD].map((password) =>
          post('reset-password', { token, password }),
        ),
      );
      const statuses = answers.map(({ status }) => status);
      expect(statuses).toContain(204);
      expect(statuses).toContain(410);
    });

    it('expires after an hour', async () => {
      const { user } = await register();
      await post('forgot-password', { email: user.email }).expect(204);
      const token = await linkTo(user.email, resetPath);
      travel(LINKS.PASSWORD_RESET.lifetime + 1000);
      await post('reset-password', { token, password: NEW_PASSWORD }).expect(
        410,
      );
    });

    it('answers the same for an unknown address, and sends nothing', async () => {
      const email = 'nobody@ardi.test';
      const { text } = await post('forgot-password', { email }).expect(204);
      expect(text).toBe('');
      await post('forgot-password', { email: 'nobody' }).expect(400);
      const { user } = await register();
      await post('forgot-password', { email: user.email }).expect(204);
      await linkTo(user.email, resetPath);
      expect(mailsTo(email)).toEqual([]);
    });

    it('sends a single link for requests sent together', async () => {
      const { user } = await register();
      const { email } = user;
      await Promise.all(
        Array.from({ length: 5 }, () => post('forgot-password', { email })),
      );
      await linkTo(email, resetPath);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(mailsTo(email, resetPath)).toHaveLength(1);
    });
  });

  describe('first administrator', () => {
    it('chooses a password from the link, then logs in', async () => {
      const email = 'admin-link@ardi.test';
      await expect(
        createAdmin(app, ` ${email.toUpperCase()}`),
      ).resolves.toMatch(email);
      const token = await linkTo(email, resetPath);
      await post('reset-password', { token, password: NEW_PASSWORD }).expect(
        204,
      );
      const { body } = await post('login', {
        email,
        password: NEW_PASSWORD,
      }).expect(200);
      expect(body.user).toMatchObject({ role: 'ADMIN', isEmailVerified: true });
      // Run again, it sends another link to the same account.
      travel(LINK_INTERVAL + 1000);
      await createAdmin(app, email);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it('never takes the account of a manager, nor a wrong address', async () => {
      const { user } = await register();
      await expect(createAdmin(app, user.email)).rejects.toThrow(/gérant/);
      await expect(createAdmin(app, '')).rejects.toThrow(/adresse/);
    });
  });
});
