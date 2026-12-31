import type { INestApplicationContext } from '@nestjs/common';
import { PasswordsService } from '../src/auth/passwords.service.js';
import { INVITATION_LIFETIME } from '../src/invitations/invitations.service.js';
import { hectaresOf, type Polygon } from '../src/common/geo/polygon.js';
import { PrismaService } from '../src/database/prisma.service.js';
import type { Prisma, User } from '../src/generated/prisma/client.js';

/** Nobody can own an address in ".test": it is reserved (RFC 2606). */
export const MANAGER_EMAIL = 'gerant@demo.ardi.test';
export const TECHNICIAN_EMAIL = 'technicien@demo.ardi.test';
const INVITED_EMAIL = 'nadia@demo.ardi.test';

export type DemoTeam = { manager: User; technician: User; farmId: string };

/**
 * The two accounts and their farm, empty. Everything is found from the address of the
 * demonstration manager: the other accounts and the other farms are never written to.
 */
export async function prepareTeam(
  app: INestApplicationContext,
  password: string,
  farm: { name: string; description: string; outline: Polygon },
): Promise<DemoTeam> {
  const prisma = app.get(PrismaService, { strict: false });
  const emailVerifiedAt = new Date();
  const passwordHash = await app
    .get(PasswordsService, { strict: false })
    .hash(password);

  return prisma.$transaction(
    async (tx) => {
      const manager = await tx.user.upsert({
        where: { email: MANAGER_EMAIL },
        create: {
          email: MANAGER_EMAIL,
          fullName: 'Salma Idrissi',
          role: 'MANAGER',
          passwordHash,
          emailVerifiedAt,
        },
        update: { passwordHash, emailVerifiedAt },
      });
      const technician = await tx.user.upsert({
        where: { email: TECHNICIAN_EMAIL },
        create: {
          email: TECHNICIAN_EMAIL,
          fullName: 'Youssef Amrani',
          role: 'TECHNICIAN',
          passwordHash,
          emailVerifiedAt,
        },
        update: { passwordHash, emailVerifiedAt },
      });
      const owned = await tx.farm.findUnique({
        where: { ownerId: manager.id },
      });
      refuseMixedAccounts(manager, technician, owned?.id ?? null);

      const values = {
        name: farm.name,
        description: farm.description,
        region: 'MARRAKECH_SAFI',
        type: 'COOPERATIVE',
        outlineGeoJson: farm.outline,
        areaHectares: hectaresOf(farm.outline),
      } as const;
      // The farm itself stays, with anyone who was invited to it since.
      if (owned) await emptyFarm(tx, owned.id);
      const { id: farmId } = owned
        ? await tx.farm.update({ where: { id: owned.id }, data: values })
        : await tx.farm.create({ data: { ...values, ownerId: manager.id } });

      const join = (id: string) =>
        tx.user.update({ where: { id }, data: { farmId } });
      const team = {
        manager: await join(manager.id),
        technician: await join(technician.id),
        farmId,
      };
      const expiresAt = new Date(Date.now() + INVITATION_LIFETIME);
      await tx.invitation.createMany({
        data: [
          {
            farmId,
            inviterId: manager.id,
            email: TECHNICIAN_EMAIL,
            status: 'ACCEPTED',
            expiresAt,
            respondedAt: new Date(),
          },
          {
            farmId,
            inviterId: manager.id,
            email: INVITED_EMAIL,
            expiresAt,
            // Nobody reads this address: nothing is really sent.
            mailedAt: new Date(),
          },
        ],
      });
      return team;
    },
    { timeout: 30_000 },
  );
}

/** Thrown before anything is erased: the transaction then changes nothing at all. */
function refuseMixedAccounts(
  manager: User,
  technician: User,
  farmId: string | null,
): void {
  if (manager.role !== 'MANAGER' || technician.role !== 'TECHNICIAN') {
    throw new Error(
      'Une adresse de démonstration appartient à un compte d’un autre rôle.',
    );
  }
  if (technician.farmId !== null && technician.farmId !== farmId) {
    throw new Error(
      `${TECHNICIAN_EMAIL} travaille dans une autre exploitation : rien n’a été modifié.`,
    );
  }
}

/**
 * A table added to the schema and left out here makes this fail on its foreign key, or
 * is emptied with the row it belongs to.
 */
async function emptyFarm(
  tx: Prisma.TransactionClient,
  farmId: string,
): Promise<void> {
  const where = { farmId };
  await tx.harvestLot.deleteMany({ where });
  await tx.animalLot.deleteMany({ where });
  await tx.stockMovement.deleteMany({ where: { inputItem: where } });
  await tx.task.deleteMany({ where });
  await tx.herd.deleteMany({ where });
  await tx.building.deleteMany({ where });
  await tx.parcel.deleteMany({ where });
  await tx.inputItem.deleteMany({ where });
  await tx.invitation.deleteMany({ where });
}
