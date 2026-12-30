import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Position } from '../common/geo/polygon.js';
import type { Environment } from '../config/environment.js';

export type ForecastDay = {
  /** "2026-12-30", in Morocco. */
  date: string;
  /** Code of the World Meteorological Organization. */
  weatherCode: number;
  /** °C. */
  min: number;
  max: number;
  /** mm. */
  rain: number;
  /** %. */
  rainChance: number;
  /** km/h. */
  gusts: number;
};

export type CurrentWeather = {
  weatherCode: number;
  isDay: boolean;
  temperature: number;
  humidity: number;
  wind: number;
};

export type Forecast = {
  current: CurrentWeather;
  days: ForecastDay[];
  readAt: Date;
};

const FORECAST_DAYS = 7;
const MINUTE = 60_000;
/** The models are run every few hours: asking more often would bring nothing new. */
const FRESH_FOR = 60 * MINUTE;
/** An older forecast is still better than none while the service is down. */
const USABLE_FOR = 12 * 60 * MINUTE;
const WAIT_AFTER_FAILURE = MINUTE;
const TIMEOUT = 5_000;
const MAX_PLACES_PER_CALL = 50;
const MAX_PLACES_KEPT = 5_000;

// Open-Meteo counts a tenth of a call for each variable beyond ten: there are eleven.
const CURRENT = [
  'is_day',
  'temperature_2m',
  'relative_humidity_2m',
  'wind_speed_10m',
  'weather_code',
];
const DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_gusts_10m_max',
];

/**
 * Reads the forecasts and keeps them in memory. Only rounded coordinates leave the farm:
 * neighbouring parcels share a forecast, and nothing tells whose they are.
 */
@Injectable()
export class OpenMeteoClient {
  private readonly logger = new Logger(OpenMeteoClient.name);
  private readonly kept = new Map<string, Forecast>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failedAt = new Map<string, number>();

  constructor(private readonly config: ConfigService<Environment, true>) {}

  /** The forecast of each place, by its key: see placeKey. */
  async read(positions: Position[]): Promise<Map<string, Forecast>> {
    const keys = [...new Set(positions.map(placeKey))];
    const now = Date.now();
    const missing = keys.filter(
      (key) =>
        !this.pending.has(key) &&
        !(this.ageOf(key, now) < FRESH_FOR) &&
        !(now - (this.failedAt.get(key) ?? -Infinity) < WAIT_AFTER_FAILURE),
    );
    for (let i = 0; i < missing.length; i += MAX_PLACES_PER_CALL) {
      const batch = missing.slice(i, i + MAX_PLACES_PER_CALL);
      const refresh = this.refresh(batch).finally(() =>
        batch.forEach((key) => this.pending.delete(key)),
      );
      batch.forEach((key) => this.pending.set(key, refresh));
    }
    await Promise.all(keys.flatMap((key) => this.pending.get(key) ?? []));

    const forecasts = new Map<string, Forecast>();
    for (const key of keys) {
      const forecast = this.kept.get(key);
      if (!forecast || this.ageOf(key, Date.now()) > USABLE_FOR) {
        throw new ServiceUnavailableException({
          code: 'WEATHER_UNAVAILABLE',
          message: 'The weather service does not answer',
        });
      }
      forecasts.set(key, forecast);
    }
    return forecasts;
  }

  private ageOf(key: string, now: number): number {
    const readAt = this.kept.get(key)?.readAt.getTime();
    return readAt === undefined ? Infinity : now - readAt;
  }

  /** Never throws: the forecast already kept may still do. */
  private async refresh(keys: string[]): Promise<void> {
    try {
      const response = await fetch(this.urlOf(keys), {
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body: unknown = await response.json();
      // A single place comes alone, several come in a list.
      const places = Array.isArray(body) ? (body as unknown[]) : [body];
      if (places.length !== keys.length) throw new Error('Missing places');
      const readAt = new Date();
      const forecasts = places.map((place) => parseForecast(place, readAt));
      this.forgetOldest(keys.length);
      keys.forEach((key, index) => {
        // Written again at the end: the first ones are the oldest.
        this.kept.delete(key);
        this.kept.set(key, forecasts[index]);
        this.failedAt.delete(key);
      });
    } catch (error) {
      keys.forEach((key) => this.failedAt.set(key, Date.now()));
      // Not the address: it may hold the key of the subscription.
      this.logger.warn(
        `Open-Meteo unavailable: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }
  }

  private urlOf(keys: string[]): URL {
    const url = new URL(
      '/v1/forecast',
      this.config.get('OPEN_METEO_URL', { infer: true }),
    );
    const places = keys.map((key) => key.split(','));
    const query = {
      latitude: places.map(([latitude]) => latitude).join(','),
      longitude: places.map(([, longitude]) => longitude).join(','),
      current: CURRENT.join(','),
      daily: DAILY.join(','),
      timezone: 'Africa/Casablanca',
      forecast_days: String(FORECAST_DAYS),
    };
    for (const [name, value] of Object.entries(query)) {
      url.searchParams.set(name, value);
    }
    const apiKey = this.config.get('OPEN_METEO_API_KEY', { infer: true });
    if (apiKey) url.searchParams.set('apikey', apiKey);
    return url;
  }

  private forgetOldest(coming: number): void {
    const extra = this.kept.size + coming - MAX_PLACES_KEPT;
    [...this.kept.keys()]
      .slice(0, Math.max(0, extra))
      .forEach((key) => this.kept.delete(key));
    if (this.failedAt.size > MAX_PLACES_KEPT) this.failedAt.clear();
  }
}

/** Latitude, then longitude, to about a kilometre: finer than the weather models. */
export const placeKey = ([longitude, latitude]: Position): string =>
  `${latitude.toFixed(2)},${longitude.toFixed(2)}`;

function parseForecast(place: unknown, readAt: Date): Forecast {
  const { current, daily } = place as {
    current: Record<string, unknown>;
    daily: Record<string, unknown[]>;
  };
  // The model may have no probability of rain for a day: the rain is then trusted.
  const chances = daily.precipitation_probability_max;
  const columns = DAILY.filter(
    (name) => name !== 'precipitation_probability_max',
  );
  const days = daily.time.flatMap((date, index) =>
    // The last day can be incomplete: the others are still worth showing.
    columns.some((name) => daily[name][index] === null)
      ? []
      : {
          date: String(date),
          weatherCode: toNumber(daily.weather_code[index]),
          min: toNumber(daily.temperature_2m_min[index]),
          max: toNumber(daily.temperature_2m_max[index]),
          rain: toNumber(daily.precipitation_sum[index]),
          rainChance: toNumber(chances[index] ?? 100),
          gusts: toNumber(daily.wind_gusts_10m_max[index]),
        },
  );
  if (days.length === 0) throw new Error('No complete day');
  return {
    readAt,
    current: {
      weatherCode: toNumber(current.weather_code),
      isDay: current.is_day === 1,
      temperature: toNumber(current.temperature_2m),
      humidity: toNumber(current.relative_humidity_2m),
      wind: toNumber(current.wind_speed_10m),
    },
    days,
  };
}

function toNumber(value: unknown): number {
  if (typeof value !== 'number') throw new Error('Unexpected answer');
  return value;
}
