import { Injectable, NotFoundException } from '@nestjs/common';
import { isUniqueConstraintError } from '../database/errors.js';
import { conflict, invalidField } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Herd, Prisma, UserRole } from '../generated/prisma/client.js';
import { requireJpeg } from './animal-photo.js';
import { isEntry } from './headcount.js';
import type { AddAnimalDto, HerdDetail, UpdateAnimalDto } from './herd.dto.js';
import { readHerd } from './herds.service.js';
import { findHerd, lockLivestock } from './livestock-rules.js';
import { requireRole } from './movements.service.js';
import { requireTrade } from './trade.js';

/** The animals followed one by one, by their ear tag. */
@Injectable()
export class AnimalsService {
  constructor(private readonly prisma: PrismaService) {}

  add(
    farmId: string,
    herdId: string,
    role: UserRole,
    { entryType, entryDate, amount, ...dto }: AddAnimalDto,
  ): Promise<HerdDetail> {
    requireRole(role, entryType);
    requireTrade(entryType, amount);
    return this.change(farmId, herdId, async (tx, herd) => {
      if (herd.tracking === 'BATCH') {
        throw conflict('HERD_IS_BATCH', 'This herd is counted as a batch');
      }
      const day = entryType === 'BIRTH' ? dto.birthDate : entryDate;
      if (!day) {
        throw invalidField(
          entryType === 'BIRTH' ? 'birthDate' : 'entryDate',
          'isDefined',
          'The day when the animal arrived is missing',
        );
      }
      if (dto.birthDate && dto.birthDate > day) {
        throw invalidField(
          'entryDate',
          'isAfterBirth',
          'entryDate must follow birthDate',
        );
      }
      await requireMother(tx, herd, dto);
      const { id } = await tx.animal.create({
        data: { ...toRow(dto), farmId, herdId },
      });
      await tx.herdMovement.create({
        data: {
          herdId,
          animalId: id,
          type: entryType,
          date: new Date(day),
          quantity: 1,
          amount,
        },
      });
    });
  }

  update(
    farmId: string,
    herdId: string,
    id: string,
    dto: UpdateAnimalDto,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx, herd) => {
      const { movements, children } = await findAnimal(tx, herdId, id);
      if (dto.sex === 'MALE' && children.length > 0) {
        throw invalidField('sex', 'isMother', 'This animal is a mother');
      }
      const birth = dto.birthDate ? new Date(dto.birthDate) : null;
      const entry = movements.find(({ type }) => isEntry(type))!;
      const isBorn = entry.type === 'BIRTH';
      const next = movements
        .filter((movement) => !isBorn || movement !== entry)
        .map(({ date }) => date.getTime());
      if (birth ? birth.getTime() > Math.min(...next) : isBorn) {
        throw invalidField(
          'birthDate',
          'isBeforeMovements',
          'birthDate must come before the movements of the animal',
        );
      }
      await requireMother(tx, herd, dto, id);
      await tx.animal.update({ where: { id }, data: toRow(dto) });
      if (isBorn) {
        await tx.herdMovement.update({
          where: { id: entry.id },
          data: { date: birth! },
        });
      }
    });
  }

  /** For an animal added by mistake: one that left the farm keeps its page instead. */
  remove(farmId: string, herdId: string, id: string): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findAnimal(tx, herdId, id);
      const care = await tx.taskAnimal.findFirst({ where: { animalId: id } });
      if (care) {
        throw conflict('ANIMAL_HAS_CARE', 'Cares are attached to this animal');
      }
      const some = { some: {} };
      const recorded = await tx.animal.findFirst({
        where: {
          id,
          OR: [{ breedings: some }, { outputs: some }, { weighings: some }],
        },
      });
      if (recorded) {
        throw conflict(
          'ANIMAL_HAS_RECORDS',
          'Breedings, milk or weighings are attached to this animal',
        );
      }
      await tx.animal.delete({ where: { id } });
    });
  }

  async findPhoto(
    farmId: string,
    herdId: string,
    id: string,
  ): Promise<Uint8Array> {
    const photo = await this.prisma.animalPhoto.findFirst({
      where: { animalId: id, animal: { farmId, herdId } },
    });
    if (!photo) {
      throw new NotFoundException({
        code: 'ANIMAL_PHOTO_NOT_FOUND',
        message: 'This animal has no photo',
      });
    }
    return photo.content;
  }

  /** The new one replaces the one before. */
  savePhoto(
    farmId: string,
    herdId: string,
    id: string,
    body: unknown,
  ): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findAnimal(tx, herdId, id);
      const content = requireJpeg(body);
      await tx.animalPhoto.upsert({
        where: { animalId: id },
        create: { animalId: id, content },
        update: { content },
      });
    });
  }

  removePhoto(farmId: string, herdId: string, id: string): Promise<HerdDetail> {
    return this.change(farmId, herdId, async (tx) => {
      await findAnimal(tx, herdId, id);
      await tx.animalPhoto.deleteMany({ where: { animalId: id } });
    });
  }

  private async change(
    farmId: string,
    herdId: string,
    write: (tx: Prisma.TransactionClient, herd: Herd) => Promise<void>,
  ): Promise<HerdDetail> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockLivestock(tx, farmId);
        await write(tx, await findHerd(tx, farmId, herdId));
        return readHerd(tx, farmId, herdId);
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw conflict('TAG_TAKEN', 'Another animal has this tag number');
      }
      throw error;
    }
  }
}

const toRow = (dto: UpdateAnimalDto) => ({
  tagNumber: dto.tagNumber,
  nationalId: dto.nationalId ?? null,
  name: dto.name ?? null,
  breed: dto.breed ?? null,
  sex: dto.sex,
  birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
  motherId: dto.motherId ?? null,
});

async function findAnimal(
  client: Prisma.TransactionClient,
  herdId: string,
  id: string,
) {
  const animal = await client.animal.findFirst({
    where: { id, herdId },
    include: { movements: true, children: { select: { id: true }, take: 1 } },
  });
  if (!animal) {
    throw new NotFoundException({
      code: 'ANIMAL_NOT_FOUND',
      message: 'This animal does not exist',
    });
  }
  return animal;
}

async function requireMother(
  client: Prisma.TransactionClient,
  { farmId, species }: Herd,
  { motherId, birthDate }: UpdateAnimalDto,
  childId?: string,
): Promise<void> {
  if (!motherId) return;
  const mother = await client.animal.findFirst({
    where: { id: motherId, farmId, sex: 'FEMALE', herd: { species } },
  });
  const isOlder =
    !mother?.birthDate || !birthDate || mother.birthDate < new Date(birthDate);
  if (!mother || mother.id === childId || !isOlder) {
    throw invalidField(
      'motherId',
      'isMother',
      'motherId must be an older female of the same species',
    );
  }
}
