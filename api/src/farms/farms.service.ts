import { ConflictException, Injectable } from '@nestjs/common';
import { hectaresOf, type Polygon } from '../common/geo/polygon.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Farm, User } from '../generated/prisma/client.js';
import type { CreateFarmDto, UpdateFarmDto } from './farm.dto.js';

@Injectable()
export class FarmsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The unique owner decides: a form sent twice creates a single farm. */
  async create(ownerId: string, dto: CreateFarmDto): Promise<Farm> {
    const { outline, ...details } = dto;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const farm = await tx.farm.create({
          data: { ownerId, ...details, ...toShape(outline) },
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

  update(farmId: string, dto: UpdateFarmDto): Promise<Farm> {
    const { outline, ...details } = dto;
    return this.prisma.farm.update({
      where: { id: farmId },
      data: { ...details, ...toShape(outline) },
    });
  }

  /** The manager first, then the technicians by name. */
  findMembers(farmId: string): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { farmId },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }
}

/** The area always comes from the outline. Without one, both stay as they are. */
const toShape = (outline?: Polygon) =>
  outline && { outlineGeoJson: outline, areaHectares: hectaresOf(outline) };
