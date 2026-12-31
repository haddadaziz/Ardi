import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { NestFactory } from '@nestjs/core';
import { createAdmin } from './admin/create-admin.js';
import { AppModule } from './app.module.js';

// node dist/create-admin.js <e-mail> [full name], see the README.
if (existsSync('../.env')) loadEnvFile('../.env');

try {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  try {
    const [address = '', ...name] = process.argv.slice(2);
    console.log(await createAdmin(app, address, name.join(' ') || undefined));
  } finally {
    await app.close();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
