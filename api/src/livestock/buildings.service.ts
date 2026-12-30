import { Injectable } from '@nestjs/common';
import { conflict } from '../common/errors/refusals.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  BuildingWithHeadcount,
  CreateBuildingDto,
  UpdateBuildingDto,
} from './building.dto.js';
import {
  findBuilding,
  lockLivestock,
  summarizeHerds,
} from './livestock-rules.js';

@Injectable()
export class BuildingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(farmId: string): Promise<BuildingWithHeadcount[]> {
    const [buildings, herds] = await Promise.all([
      this.prisma.building.findMany({
        where: { farmId },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      summarizeHerds(this.prisma, { farmId, buildingId: { not: null } }),
    ]);
    return buildings.map((building) => ({
      ...building,
      headcount: herds
        .filter(({ buildingId }) => buildingId === building.id)
        .reduce((sum, { headcount }) => sum + headcount, 0),
    }));
  }

  async create(
    farmId: string,
    { ...values }: CreateBuildingDto,
  ): Promise<BuildingWithHeadcount> {
    const building = await this.prisma.building.create({
      data: { ...values, farmId },
    });
    return { ...building, headcount: 0 };
  }

  async update(
    farmId: string,
    id: string,
    dto: UpdateBuildingDto,
  ): Promise<BuildingWithHeadcount> {
    await findBuilding(this.prisma, farmId, id);
    const building = await this.prisma.building.update({
      where: { id },
      data: dto,
    });
    const herds = await summarizeHerds(this.prisma, { farmId, buildingId: id });
    return {
      ...building,
      headcount: herds.reduce((sum, { headcount }) => sum + headcount, 0),
    };
  }

  /** Refused while animals live there. The herds that are over only lose their address. */
  async remove(farmId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockLivestock(tx, farmId);
      await findBuilding(tx, farmId, id);
      const herds = await summarizeHerds(tx, { farmId, buildingId: id });
      if (herds.some(({ headcount }) => headcount > 0)) {
        throw conflict('BUILDING_IN_USE', 'Animals live in this building');
      }
      await tx.herd.updateMany({
        where: { farmId, buildingId: id },
        data: { buildingId: null },
      });
      await tx.building.delete({ where: { id } });
    });
  }
}
