import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { OpenMeteoClient } from './open-meteo.client.js';
import { WeatherController } from './weather.controller.js';
import { WeatherService } from './weather.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [WeatherController],
  providers: [OpenMeteoClient, WeatherService],
})
export class WeatherModule {}
