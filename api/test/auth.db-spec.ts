import { Controller, Get, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { Roles } from '../src/auth/decorators/roles.decorator.js';
import type { SessionDto } from '../src/auth/dto/session.dto.js';
import {
  ACCESS_TOKEN_LIFETIME,
  REFRESH_TOKEN_LIFETIME,
  REUSE_TOLERANCE,
} from '../src/auth/tokens.service.js';
import { PrismaService } from '../src/database/prisma.service.js';

/** Exists only in this test, to exercise the global guards. */
@Controller('guarded')
class GuardedController {
  @Get('anyone')
  anyone() {
    return 'ok';
  }

  @Roles('MANAGER', 'ADMIN')
  @Get('managers')
  managers() {
    return 'ok';
  }
}

const PASSWORD = 'olives-et-soleil';

describe('Accounts and sessions', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ DATABASE_URL: inject('databaseUrl') }),
    );
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [GuardedController],
    })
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

  afterEach(() => {
    vi.useRealTimers();
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/auth/${path}`).send(body);
  const get = (path: string, token = '') =>
    request(app.getHttpServer())
      .get(`/api/${path}`)
      .set('Authorization', `Bearer ${token}`);
  const refresh = (refreshToken: string) => post('refresh', { refreshToken });

  function newAccount(values: object = {}) {
    return {
      fullName: 'Salma Idrissi',
      email: `salma${++counter}@ardi.test`,
      password: PASSWORD,
      role: 'MANAGER',
      ...values,
    };
  }

  async function register(values?: object): Promise<SessionDto> {
    const { body } = await post('register', newAccount(values)).expect(201);
    return body as SessionDto;
  }

  /** Moves the clock only: the timers of the server and the database keep running. */
  function travel(milliseconds: number) {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + milliseconds });
  }

  describe('sign-up', () => {
    it('normalizes the account and never shows or stores the password', async () => {
      const response = await post(
        'register',
        newAccount({
          fullName: '  Salma   Idrissi ',
          email: '  Salma.Idrissi@Ardi.Test ',
        }),
      ).expect(201);
      expect(response.body.user).toMatchObject({
        fullName: 'Salma Idrissi',
        email: 'salma.idrissi@ardi.test',
        role: 'MANAGER',
        farmId: null,
      });
      expect(response.text).not.toMatch(/password|argon2/i);

      const stored = await prisma.user.findUniqueOrThrow({
        where: { id: response.body.user.id },
        include: { refreshTokens: true },
      });
      expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
      expect(stored.refreshTokens[0].tokenHash).not.toBe(
        response.body.refreshToken,
      );
    });

    it('refuses an e-mail already used, even written differently', async () => {
      const { user } = await register();
      const { body } = await post(
        'register',
        newAccount({ email: user.email.toUpperCase() }),
      ).expect(409);
      expect(body.code).toBe('EMAIL_TAKEN');
    });

    it('keeps one account when the same sign-up arrives twice', async () => {
      const account = newAccount();
      const responses = await Promise.all([
        post('register', account),
        post('register', account),
      ]);
      const statuses = responses.map(({ status }) => status);
      expect(statuses).toContain(201);
      expect(statuses).toContain(409);
    });

    it.each([
      ['an administrator role', { role: 'ADMIN' }, 'role'],
      ['a short password', { password: '1234567' }, 'password'],
      ['a wrong e-mail', { email: 'salma' }, 'email'],
      ['an empty name', { fullName: '   ' }, 'fullName'],
      ['a farm chosen by the user', { farmId: 'x' }, 'farmId'],
    ])('refuses %s', async (_, values, field) => {
      const { body } = await post('register', newAccount(values)).expect(400);
      expect(body.fields.map((f: { field: string }) => f.field)).toEqual([
        field,
      ]);
    });
  });

  describe('login', () => {
    it('opens a session whatever the case of the e-mail', async () => {
      const { user } = await register();
      const { body } = await post('login', {
        email: ` ${user.email.toUpperCase()}`,
        password: PASSWORD,
      }).expect(200);
      expect(body.user).toEqual(user);
    });

    it('answers the same to a wrong password and to an unknown e-mail', async () => {
      const { user } = await register();
      const answers = await Promise.all(
        [user.email, 'nobody@ardi.test'].map((email) =>
          post('login', { email, password: 'wrong' }).expect(401),
        ),
      );
      for (const { body } of answers) {
        expect(body).toMatchObject({
          code: 'INVALID_CREDENTIALS',
          message: 'Wrong e-mail or password',
        });
      }
    });

    it('stops password guessing on an account, without blocking the others', async () => {
      const [target, other] = [await register(), await register()];
      const attempt = (email: string, password: string) =>
        post('login', { email, password });
      for (let i = 0; i < 10; i++) {
        await attempt(target.user.email, `wrong-${i}`).expect(401);
      }
      const { body } = await attempt(
        ` ${target.user.email.toUpperCase()}`,
        PASSWORD,
      ).expect(429);
      expect(body.code).toBe('TOO_MANY_REQUESTS');
      await attempt(other.user.email, PASSWORD).expect(200);
    });
  });

  describe('access token and roles', () => {
    it('gives the profile of the connected user', async () => {
      const { accessToken, user } = await register();
      const { body } = await get('auth/me', accessToken).expect(200);
      expect(body).toEqual(user);
    });

    it('requires a login by default', async () => {
      const { body } = await get('guarded/anyone').expect(401);
      expect(body.code).toBe('UNAUTHENTICATED');
      await get('guarded/anyone', 'not.a.token').expect(401);
      const { accessToken } = await register();
      await get('guarded/anyone', accessToken).expect(200);
    });

    it('refuses an expired token, and the token of a deleted account', async () => {
      const { accessToken, user } = await register();
      travel(ACCESS_TOKEN_LIFETIME + 1000);
      await get('auth/me', accessToken).expect(401);
      vi.useRealTimers();
      await prisma.user.delete({ where: { id: user.id } });
      await get('auth/me', accessToken).expect(401);
    });

    it('applies the roles, and a new role at once', async () => {
      const manager = await register();
      const technician = await register({ role: 'TECHNICIAN' });
      await get('guarded/managers', manager.accessToken).expect(200);
      const { body } = await get(
        'guarded/managers',
        technician.accessToken,
      ).expect(403);
      expect(body.code).toBe('ROLE_NOT_ALLOWED');

      await prisma.user.update({
        where: { id: technician.user.id },
        data: { role: 'ADMIN' },
      });
      await get('guarded/managers', technician.accessToken).expect(200);
    });
  });

  describe('refresh token', () => {
    it('gives new tokens that work', async () => {
      const session = await register();
      const { body } = await refresh(session.refreshToken).expect(200);
      expect(body.refreshToken).not.toBe(session.refreshToken);
      await get('auth/me', body.accessToken).expect(200);
      await refresh(body.refreshToken).expect(200);
    });

    it('accepts two requests sent together with the same token', async () => {
      const { refreshToken } = await register();
      const responses = await Promise.all([
        refresh(refreshToken),
        refresh(refreshToken),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    });

    it('closes every session of the account when an old token comes back', async () => {
      const stolen = await register();
      const { body: other } = await post('login', {
        email: stolen.user.email,
        password: PASSWORD,
      }).expect(200);
      const { body: next } = await refresh(stolen.refreshToken).expect(200);

      travel(REUSE_TOLERANCE + 1000);
      const { body } = await refresh(stolen.refreshToken).expect(401);
      expect(body.code).toBe('INVALID_REFRESH_TOKEN');
      await refresh(next.refreshToken).expect(401);
      await refresh(other.refreshToken).expect(401);
    });

    it('refuses an expired or unknown token', async () => {
      const { refreshToken } = await register();
      travel(REFRESH_TOKEN_LIFETIME + 1000);
      await refresh(refreshToken).expect(401);
      await refresh('unknown').expect(401);
    });
  });

  describe('logout', () => {
    it('ends this session, its previous token included, and no other', async () => {
      const session = await register();
      const { body: other } = await post('login', {
        email: session.user.email,
        password: PASSWORD,
      }).expect(200);
      const { body: next } = await refresh(session.refreshToken).expect(200);

      await post('logout', { refreshToken: next.refreshToken }).expect(204);
      await refresh(next.refreshToken).expect(401);
      await refresh(session.refreshToken).expect(401);
      await refresh(other.refreshToken).expect(200);
    });

    it('accepts an unknown token', async () => {
      await post('logout', { refreshToken: 'unknown' }).expect(204);
    });
  });
});
