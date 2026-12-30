import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module.js';
import { MANAGER_EMAIL, TECHNICIAN_EMAIL } from './accounts.js';
import { createDemoFarm } from './farm.js';
import { readPassword } from './settings.js';

// Without Docker, the settings come from the .env file at the root of the repository.
if (existsSync('../.env')) loadEnvFile('../.env');

try {
  const password = readPassword(process.env);
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
    abortOnError: false,
  });
  try {
    const { name, lotCode } = await createDemoFarm(app, password);
    console.log(`
${name} est prête.

  Gérant       ${MANAGER_EMAIL}
  Technicien   ${TECHNICIAN_EMAIL}
  Mot de passe ${password}

  Fiche publique d'un lot : /lot/${lotCode}

Les dates partent d'aujourd'hui. Relancez la commande pour remettre la ferme à neuf :
ce qui a été ajouté dans cette ferme est alors effacé, et rien d'autre.
`);
  } finally {
    await app.close();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
