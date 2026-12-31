import type { INestApplication } from '@nestjs/common';
import type { SessionDto } from '../../src/auth/dto/session.dto.js';
import { PrismaService } from '../../src/database/prisma.service.js';

/** As if the person had opened the link: a technician needs it to join a farm. */
export async function verifyEmail(
  app: INestApplication,
  { user }: SessionDto,
): Promise<void> {
  await app.get(PrismaService, { strict: false }).user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });
}
