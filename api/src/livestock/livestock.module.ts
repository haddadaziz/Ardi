import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AnimalsService } from './animals.service.js';
import { BuildingsController } from './buildings.controller.js';
import { BuildingsService } from './buildings.service.js';
import { HerdLifeController, HerdsController } from './herds.controller.js';
import { HerdsService } from './herds.service.js';
import { MovementsService } from './movements.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [BuildingsController, HerdsController, HerdLifeController],
  providers: [BuildingsService, HerdsService, AnimalsService, MovementsService],
})
export class LivestockModule {}
