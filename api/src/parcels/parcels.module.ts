import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CropsController, ParcelsController } from './parcels.controller.js';
import { ParcelsService } from './parcels.service.js';
import { SeasonsController } from './seasons.controller.js';
import { SeasonsService } from './seasons.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ParcelsController, SeasonsController, CropsController],
  providers: [ParcelsService, SeasonsService],
})
export class ParcelsModule {}
