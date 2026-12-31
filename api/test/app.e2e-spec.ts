import { readFile } from 'node:fs/promises';
import {
  Body,
  ConflictException,
  Controller,
  Get,
  type INestApplication,
  Logger,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsEmail, IsPositive, ValidateNested } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/app.setup.js';
import { Public } from '../src/auth/decorators/public.decorator.js';
import { PrismaService } from '../src/database/prisma.service.js';

type Operation = {
  summary?: string;
  tags: string[];
  security?: unknown[];
  responses: Record<string, { content?: unknown }>;
  parameters?: { name: string; in: string; description?: string }[];
};

class AreaDto {
  @IsPositive()
  hectares: number;
}

class SampleDto {
  @IsEmail()
  email: string;

  @ValidateNested()
  @Type(() => AreaDto)
  area: AreaDto;
}

/** Exists only in this test, to exercise the global pipe and filter. */
@Public()
@Controller('sample')
class SampleController {
  @Post()
  create(@Body() body: SampleDto) {
    return body;
  }

  @Get('conflict')
  conflict() {
    throw new ConflictException('Harvest blocked');
  }

  @Get('crash')
  crash() {
    throw new Error('secret detail');
  }
}

describe('API (e2e)', () => {
  let app: INestApplication<App>;
  const isReachable = vi.fn<() => Promise<boolean>>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [SampleController],
    })
      .overrideProvider(PrismaService)
      .useValue({ isReachable })
      .compile();
    app = module.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports a healthy API', async () => {
    isReachable.mockResolvedValue(true);
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok', database: 'up' });
  });

  it('answers 503 when the database is down', async () => {
    isReachable.mockResolvedValue(false);
    const { body } = await request(app.getHttpServer())
      .get('/api/health')
      .expect(503);
    expect(body).toMatchObject({
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
      path: '/api/health',
    });
  });

  it('accepts a valid body', async () => {
    const valid = { email: 'a@ardi.ma', area: { hectares: 4.4 } };
    await request(app.getHttpServer())
      .post('/api/sample')
      .send(valid)
      .expect(201, valid);
  });

  it('lists each refused field, nested and unknown ones included', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/api/sample')
      .send({ email: 'no', area: { hectares: -1 }, role: 'ADMIN' })
      .expect(400);
    expect(body).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
    expect(
      body.fields.map((f: { field: string; rules: string[] }) => [
        f.field,
        f.rules,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['email', ['isEmail']],
        ['area.hectares', ['isPositive']],
        ['role', ['whitelistValidation']],
      ]),
    );
  });

  it('answers 400 to malformed JSON', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/api/sample')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(body).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
  });

  it.each([
    ['/api/unknown', 404, 'NOT_FOUND'],
    ['/api/sample/conflict', 409, 'CONFLICT'],
    ['/api/sample/crash', 500, 'INTERNAL_SERVER_ERROR'],
  ])('answers %s with %i in the common shape', async (path, status, code) => {
    const { body, text } = await request(app.getHttpServer())
      .get(path)
      .expect(status);
    expect(body).toMatchObject({ statusCode: status, code, path });
    expect(text).not.toContain('secret detail');
  });

  it('logs each request without its private values', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    await request(app.getHttpServer())
      .post('/api/sample?email=query@ardi.ma')
      .send({ email: 'body@ardi.ma', area: { hectares: 1 } })
      .expect(201);
    const lines = log.mock.calls.map(([line]) => String(line));
    log.mockRestore();
    expect(lines).toEqual([
      expect.stringMatching(/^POST \/api\/sample 201 \d+ms$/),
    ]);
  });

  it('documents the health endpoint and the error shape', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    expect(Object.keys(body.paths)).toContain('/api/health');
    expect(Object.keys(body.components.schemas)).toEqual(
      expect.arrayContaining(['HealthDto', 'ErrorResponseDto']),
    );
  });

  it('documents every route', async () => {
    const { body } = await request(app.getHttpServer()).get('/api/docs-json');
    const { version } = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { version: string };
    expect(body.info.version).toBe(version);

    const tags = body.tags.map(({ name }: { name: string }) => name);
    const usedTags = new Set<string>();
    const gaps: string[] = [];
    for (const [path, methods] of Object.entries<Record<string, Operation>>(
      body.paths,
    )) {
      if (path.startsWith('/api/sample')) continue;
      for (const [method, operation] of Object.entries(methods)) {
        const { summary, responses, parameters = [], security } = operation;
        const missing = [
          !summary && 'summary',
          !operation.tags.every((tag) => tags.includes(tag)) && 'known tag',
          security && !responses['401'] && '401',
          path.includes('{') && !responses['404'] && '404',
          ...Object.entries(responses).map(
            ([status, { content }]) =>
              status !== '204' && !content && `body of ${status}`,
          ),
          ...parameters.map(
            (parameter) =>
              parameter.in === 'query' &&
              !parameter.description &&
              `description of ${parameter.name}`,
          ),
        ].filter(Boolean);
        operation.tags.forEach((tag) => usedTags.add(tag));
        if (missing.length > 0) {
          gaps.push(`${method} ${path}: ${missing.join(', ')}`);
        }
      }
    }
    expect(gaps).toEqual([]);
    expect([...usedTags].sort()).toEqual([...tags].sort());
  });
});
