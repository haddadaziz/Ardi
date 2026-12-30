import { ApiProperty } from '@nestjs/swagger';
import { SeverityLevel } from '../generated/prisma/client.js';
import { CROP_STAGES, type CropStage } from './crop-stages.js';
import {
  ALERT_TYPES,
  type AlertType,
  WEATHER_ADVICE,
  type WeatherAdvice,
} from './weather-rules.js';

export class CurrentWeatherDto {
  @ApiProperty({ example: 1, description: 'Code météo de l’OMM' })
  weatherCode: number;

  @ApiProperty()
  isDay: boolean;

  @ApiProperty({ example: 18.4, description: '°C' })
  temperature: number;

  @ApiProperty({ example: 62, description: '%' })
  humidity: number;

  @ApiProperty({ example: 12.5, description: 'km/h' })
  wind: number;
}

export class ForecastDayDto {
  @ApiProperty({ example: '2027-01-02', format: 'date' })
  date: string;

  @ApiProperty({ example: 61, description: 'Code météo de l’OMM' })
  weatherCode: number;

  @ApiProperty({ example: 7.2, description: '°C' })
  min: number;

  @ApiProperty({ example: 19.6, description: '°C' })
  max: number;

  @ApiProperty({ example: 12.4, description: 'mm' })
  rain: number;

  @ApiProperty({ example: 80, description: 'Probabilité de pluie, en %' })
  rainChance: number;

  @ApiProperty({ example: 45.7, description: 'Rafales, en km/h' })
  gusts: number;
}

export class ForecastDto {
  @ApiProperty({ type: CurrentWeatherDto })
  current: CurrentWeatherDto;

  @ApiProperty({ type: [ForecastDayDto], description: 'Sept jours' })
  days: ForecastDayDto[];

  @ApiProperty({ description: 'Heure de lecture chez Open-Meteo' })
  readAt: Date;
}

export class DisturbedTaskDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Tour d’eau' })
  title: string;

  @ApiProperty({ example: '2027-01-02', format: 'date' })
  scheduledDate: string;
}

export class WeatherAlertDto {
  @ApiProperty({ enum: ALERT_TYPES })
  type: AlertType;

  @ApiProperty({ enum: SeverityLevel, enumName: 'SeverityLevel' })
  severity: SeverityLevel;

  @ApiProperty({ example: '2027-01-02', format: 'date' })
  from: string;

  @ApiProperty({ example: '2027-01-03', format: 'date' })
  to: string;

  @ApiProperty({
    example: 24.5,
    description: 'Pluie totale en mm, pire température en °C ou rafale en km/h',
  })
  value: number;

  @ApiProperty({
    enum: CROP_STAGES,
    nullable: true,
    description: 'Stade estimé de la culture. Vide pour un bâtiment',
  })
  stage: CropStage | null;

  @ApiProperty({ enum: WEATHER_ADVICE, isArray: true })
  advice: WeatherAdvice[];

  @ApiProperty({
    type: [DisturbedTaskDto],
    description: 'Interventions prévues que cette météo gêne',
  })
  tasks: DisturbedTaskDto[];
}

export class PlaceWeatherDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 0, description: 'Position dans « forecasts »' })
  forecast: number;

  @ApiProperty({ type: [WeatherAlertDto] })
  alerts: WeatherAlertDto[];
}

export class WeatherDto {
  @ApiProperty({
    type: [ForecastDto],
    description: 'Les lieux voisins partagent la même prévision',
  })
  forecasts: ForecastDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Prévision du domaine. Vide si rien n’est placé sur la carte',
  })
  farm: number | null;

  @ApiProperty({ type: [PlaceWeatherDto] })
  parcels: PlaceWeatherDto[];

  @ApiProperty({ type: [PlaceWeatherDto] })
  buildings: PlaceWeatherDto[];
}
