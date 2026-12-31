import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  type AccountPageDto,
  type AccountQueryDto,
  type FarmPageDto,
  type FarmQueryDto,
  type OverviewDto,
  SupervisedAccountDto,
  type SupervisedFarmDetailDto,
  SupervisedFarmDto,
} from './admin.dto.js';

export const PAGE_SIZE = 25;
const RECENT = 30 * 24 * 60 * 60_000;

const latestFirst = [{ createdAt: 'desc' as const }, { id: 'asc' as const }];
const active = { where: { isArchived: false } };

/** Reads the whole platform, for an administrator only. It never writes. */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<OverviewDto> {
    const recent = { gte: new Date(Date.now() - RECENT) };
    const { farm, user, parcel } = this.prisma;
    const [
      farms,
      activeFarms,
      newFarms,
      area,
      managers,
      technicians,
      unverifiedAccounts,
      accountsWithoutFarm,
    ] = await Promise.all([
      farm.count(),
      farm.count({ where: { members: { some: { lastSeenAt: recent } } } }),
      farm.count({ where: { createdAt: recent } }),
      parcel.aggregate({ ...active, _sum: { areaHectares: true } }),
      user.count({ where: { role: 'MANAGER' } }),
      user.count({ where: { role: 'TECHNICIAN' } }),
      user.count({ where: { emailVerifiedAt: null } }),
      user.count({ where: { role: { not: 'ADMIN' }, farmId: null } }),
    ]);
    return {
      farms,
      activeFarms,
      newFarms,
      parcelHectares: area._sum.areaHectares ?? 0,
      managers,
      technicians,
      unverifiedAccounts,
      accountsWithoutFarm,
    };
  }

  async findFarms({
    search,
    region,
    page,
  }: FarmQueryDto): Promise<FarmPageDto> {
    const where: Prisma.FarmWhereInput = {
      region,
      ...(search && {
        OR: [
          { name: contains(search) },
          { owner: { fullName: contains(search) } },
          { owner: { email: contains(search) } },
        ],
      }),
    };
    const [total, farms] = await Promise.all([
      this.prisma.farm.count({ where }),
      this.prisma.farm.findMany({
        where,
        include: {
          owner: { select: { fullName: true } },
          members: { select: { lastSeenAt: true } },
          _count: { select: { parcels: active } },
        },
        orderBy: latestFirst,
        ...pageOf(page),
      }),
    ]);
    return {
      items: farms.map((farm) => SupervisedFarmDto.from(farm)),
      ...position(total, page),
    };
  }

  async findFarm(id: string): Promise<SupervisedFarmDetailDto> {
    const farm = await this.prisma.farm.findUnique({
      where: { id },
      include: {
        owner: { select: { fullName: true } },
        members: { orderBy: [{ role: 'asc' }, { fullName: 'asc' }] },
        _count: {
          select: {
            parcels: active,
            buildings: true,
            herds: true,
            tasks: true,
            harvestLots: true,
            animalLots: true,
            invitations: {
              where: { status: 'PENDING', expiresAt: { gt: new Date() } },
            },
          },
        },
      },
    });
    if (!farm) {
      throw new NotFoundException({
        code: 'FARM_NOT_FOUND',
        message: 'No farm has this id',
      });
    }
    const area = await this.prisma.parcel.aggregate({
      where: { farmId: id, isArchived: false },
      _sum: { areaHectares: true },
    });
    const { buildings, herds, tasks, invitations } = farm._count;
    return {
      ...SupervisedFarmDto.from(farm),
      description: farm.description,
      parcelHectares: area._sum.areaHectares ?? 0,
      usage: {
        buildings,
        herds,
        tasks,
        lots: farm._count.harvestLots + farm._count.animalLots,
        pendingInvitations: invitations,
      },
      team: farm.members.map((member) => SupervisedAccountDto.from(member)),
    };
  }

  async findAccounts({
    search,
    role,
    page,
  }: AccountQueryDto): Promise<AccountPageDto> {
    const where: Prisma.UserWhereInput = {
      role,
      ...(search && {
        OR: [{ fullName: contains(search) }, { email: contains(search) }],
      }),
    };
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: { farm: { select: { id: true, name: true } } },
        orderBy: latestFirst,
        ...pageOf(page),
      }),
    ]);
    return {
      items: users.map((user) => ({
        ...SupervisedAccountDto.from(user),
        farm: user.farm,
      })),
      ...position(total, page),
    };
  }
}

/** The database reads % and _ as wildcards: here, they are plain characters. */
const contains = (text: string) => ({
  contains: text.replace(/[\\%_]/g, '\\$&'),
  mode: 'insensitive' as const,
});

const pageOf = (page: number) => ({
  skip: (page - 1) * PAGE_SIZE,
  take: PAGE_SIZE,
});

const position = (total: number, page: number) => ({
  total,
  page,
  pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
});
