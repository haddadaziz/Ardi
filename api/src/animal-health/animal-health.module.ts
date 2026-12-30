import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import {
  AnimalHealthController,
  HerdHealthController,
} from './animal-health.controller.js';
import { AnimalHealthService } from './animal-health.service.js';
import { DiseasesService } from './diseases.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [AnimalHealthController, HerdHealthController],
  providers: [AnimalHealthService, DiseasesService],
})
export class AnimalHealthModule {}
