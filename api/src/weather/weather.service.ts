import { Injectable } from '@nestjs/common';
import {
  centerOf,
  type Polygon,
  type Position,
} from '../common/geo/polygon.js';
import { PrismaService } from '../database/prisma.service.js';
import { summarizeHerds } from '../livestock/livestock-rules.js';
import { today, toDay } from '../parcels/season.js';
import { OpenMeteoClient, placeKey } from './open-meteo.client.js';
import type { WeatherDto } from './weather.dto.js';
import { alertsOfBuilding, alertsOfParcel } from './weather-rules.js';

@Injectable()
export class WeatherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openMeteo: OpenMeteoClient,
  ) {}

  /** The forecast of every place of the farm, with what it means for each of them. */
  async read(farmId: string): Promise<WeatherDto> {
    const [farm, parcels, buildings, herds] = await Promise.all([
      this.prisma.farm.findUniqueOrThrow({ where: { id: farmId } }),
      this.prisma.parcel.findMany({
        where: { farmId, isArchived: false },
        include: {
          cropRotations: { where: { endDate: null }, include: { crop: true } },
          tasks: {
            where: { status: { in: ['TODO', 'IN_PROGRESS'] } },
            orderBy: [{ scheduledDate: 'asc' }, { id: 'asc' }],
          },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.building.findMany({
        where: { farmId },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      summarizeHerds(this.prisma, { farmId, buildingId: { not: null } }),
    ]);

    const fields = parcels.map((parcel) => ({
      ...parcel,
      at: centerOf(parcel.polygonGeoJson as Polygon),
    }));
    const barns = buildings.map((building) => ({
      ...building,
      at: [building.longitude, building.latitude] satisfies Position,
    }));
    const outline = farm.outlineGeoJson as Polygon | null;
    const home = outline ? centerOf(outline) : [...fields, ...barns].at(0)?.at;
    if (!home) return { forecasts: [], farm: null, parcels: [], buildings: [] };

    const read = await this.openMeteo.read([
      home,
      ...fields.map(({ at }) => at),
      ...barns.map(({ at }) => at),
    ]);
    const keys = [...read.keys()];
    // A forecast read before midnight still starts with yesterday.
    const start = today();
    const forecasts = [...read.values()].map((forecast) => ({
      ...forecast,
      days: forecast.days.filter(({ date }) => date >= start),
    }));
    const indexOf = (at: Position) => keys.indexOf(placeKey(at));

    return {
      forecasts,
      farm: indexOf(home),
      parcels: fields.map(
        ({ id, at, cropRotations: [season], irrigationSystem, tasks }) => ({
          id,
          forecast: indexOf(at),
          alerts: alertsOfParcel(forecasts[indexOf(at)].days, {
            crop: season
              ? {
                  code: season.crop.code,
                  sowingDate: toDay(season.sowingDate),
                }
              : null,
            irrigationSystem,
            tasks: tasks.map((task) => ({
              ...task,
              scheduledDate: toDay(task.scheduledDate),
            })),
          }),
        }),
      ),
      buildings: barns.map(({ id, at }) => ({
        id,
        forecast: indexOf(at),
        alerts: alertsOfBuilding(
          forecasts[indexOf(at)].days,
          herds
            .filter(
              ({ buildingId, headcount }) => buildingId === id && headcount > 0,
            )
            .map(({ species }) => species),
        ),
      })),
    };
  }
}
