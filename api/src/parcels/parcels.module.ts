import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CropsController, ParcelsController } from './parcels.controller.js';
import { ParcelsService } from './parcels.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [ParcelsController, CropsController],
  providers: [ParcelsService],
})
export class ParcelsModule {}
