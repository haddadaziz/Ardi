import type { INestApplicationContext } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { AccountLinksService } from '../auth/account-links.service.js';
import { PasswordsService } from '../auth/passwords.service.js';
import { newSecret } from '../auth/secrets.js';
import { normalizeEmail } from '../common/validation/normalize.js';
import { UsersService } from '../users/users.service.js';

/**
 * Nobody can sign up as an administrator: whoever holds the server creates the account.
 * The password is chosen from the link received, so it is never typed in a command.
 */
export async function createAdmin(
  app: INestApplicationContext,
  address: string,
  fullName = 'Administrateur Ardi',
): Promise<string> {
  const email = normalizeEmail(address);
  if (!isEmail(email)) {
    throw new Error('Indiquez l’adresse e-mail de l’administrateur.');
  }
  const users = app.get(UsersService, { strict: false });
  const existing = await users.findByEmail(email);
  if (existing && existing.role !== 'ADMIN') {
    throw new Error(
      `${email} a déjà un compte gérant ou technicien : choisissez une autre adresse.`,
    );
  }
  const admin =
    existing ??
    (await users.create({
      email,
      fullName,
      role: 'ADMIN',
      // Nobody knows it: only the link opens the account.
      passwordHash: await app
        .get(PasswordsService, { strict: false })
        .hash(newSecret()),
    }));
  const isSent = await app
    .get(AccountLinksService, { strict: false })
    .send('PASSWORD_RESET', admin);
  return isSent
    ? `Compte administrateur prêt. Le lien pour choisir le mot de passe est parti à ${email}. Il sert une seule fois, pendant une heure.`
    : `Un lien est déjà parti à ${email} il y a moins d’une minute.`;
}
