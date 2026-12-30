import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FarmsController } from './farms.controller.js';
import { FarmsService } from './farms.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [FarmsController],
  providers: [FarmsService],
})
export class FarmsModule {}
