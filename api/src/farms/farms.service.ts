import { ConflictException, Injectable } from '@nestjs/common';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Farm, User } from '../generated/prisma/client.js';
import type { CreateFarmDto, UpdateFarmDto } from './farm.dto.js';

@Injectable()
export class FarmsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The unique owner decides: a form sent twice creates a single farm. */
  async create(ownerId: string, dto: CreateFarmDto): Promise<Farm> {
    const { name, region, type, description } = dto;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const farm = await tx.farm.create({
          data: { ownerId, name, region, type, description },
        });
        await tx.user.update({
          where: { id: ownerId },
          data: { farmId: farm.id },
        });
        return farm;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException({
          code: 'FARM_ALREADY_CREATED',
          message: 'This manager already has a farm',
        });
      }
      throw error;
    }
  }

  find(farmId: string): Promise<Farm> {
    return this.prisma.farm.findUniqueOrThrow({ where: { id: farmId } });
  }

  update(farmId: string, data: UpdateFarmDto): Promise<Farm> {
    return this.prisma.farm.update({ where: { id: farmId }, data });
  }

  /** The manager first, then the technicians by name. */
  findMembers(farmId: string): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { farmId },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }
}
