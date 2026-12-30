import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CropsController, ParcelsController } from './parcels.controller.js';
import { IssuesController } from './issues.controller.js';
import { IssuesService } from './issues.service.js';
import { ParcelsService } from './parcels.service.js';
import { SeasonsController } from './seasons.controller.js';
import { SeasonsService } from './seasons.service.js';
import { SoilController } from './soil.controller.js';
import { SoilService } from './soil.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [
    ParcelsController,
    SeasonsController,
    SoilController,
    IssuesController,
    CropsController,
  ],
  providers: [ParcelsService, SeasonsService, SoilService, IssuesService],
})
export class ParcelsModule {}
