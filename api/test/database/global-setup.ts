import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { PrismaPg } from '@prisma/adapter-pg';
import type { TestProject } from 'vitest/node';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const TEST_DATABASE = 'ardi_test';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Rebuilds a separate database from the migrations: development data is never touched. */
export default async function setup(project: TestProject): Promise<void> {
  if (existsSync('../.env')) loadEnvFile('../.env');
  const developmentUrl = process.env.DATABASE_URL;
  if (!developmentUrl) throw new Error('DATABASE_URL is missing, see .env');

  const admin = new PrismaClient({
    adapter: new PrismaPg({ connectionString: developmentUrl }),
  });
  try {
    await admin.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`,
    );
    await admin.$executeRawUnsafe(`CREATE DATABASE ${TEST_DATABASE}`);
  } finally {
    await admin.$disconnect();
  }

  const url = new URL(developmentUrl);
  url.pathname = `/${TEST_DATABASE}`;
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
  project.provide('databaseUrl', url.href);
}
