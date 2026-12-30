import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { defineConfig } from 'prisma/config';

// Without Docker, the settings come from the .env file at the root of the repository.
if (existsSync('../.env')) loadEnvFile('../.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` runs without a database, so the address may be missing here.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
