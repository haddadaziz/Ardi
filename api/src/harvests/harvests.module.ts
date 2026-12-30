import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { HarvestsController } from './harvests.controller.js';
import { HarvestsService } from './harvests.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [HarvestsController],
  providers: [HarvestsService],
})
export class HarvestsModule {}
