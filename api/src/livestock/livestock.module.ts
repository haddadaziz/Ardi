import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AnimalsService } from './animals.service.js';
import { BreedingsService } from './breedings.service.js';
import { BuildingsController } from './buildings.controller.js';
import { BuildingsService } from './buildings.service.js';
import {
  BreedingsController,
  HerdBreedingsController,
  HerdProductionController,
} from './herd-production.controller.js';
import { HerdLifeController, HerdsController } from './herds.controller.js';
import { HerdsService } from './herds.service.js';
import { MovementsService } from './movements.service.js';
import { ProductionsService } from './productions.service.js';
import { RationsService } from './rations.service.js';
import { WeighingsService } from './weighings.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [
    BuildingsController,
    HerdsController,
    HerdLifeController,
    HerdProductionController,
    BreedingsController,
    HerdBreedingsController,
  ],
  providers: [
    BuildingsService,
    HerdsService,
    AnimalsService,
    MovementsService,
    RationsService,
    BreedingsService,
    ProductionsService,
    WeighingsService,
  ],
})
export class LivestockModule {}
