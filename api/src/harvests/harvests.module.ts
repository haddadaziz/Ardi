import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AnimalLotsController } from './animal-lots.controller.js';
import { AnimalLotsService } from './animal-lots.service.js';
import { HarvestsController } from './harvests.controller.js';
import { HarvestsService } from './harvests.service.js';
import { PublicLotsController } from './public-lots.controller.js';

@Module({
  imports: [DatabaseModule, AnalyticsModule],
  controllers: [HarvestsController, AnimalLotsController, PublicLotsController],
  providers: [HarvestsService, AnimalLotsService],
})
export class HarvestsModule {}
