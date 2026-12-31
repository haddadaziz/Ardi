import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module.js';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { AnimalHealthModule } from './animal-health/animal-health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { validateEnvironment } from './config/environment.js';
import { FarmsModule } from './farms/farms.module.js';
import { HarvestsModule } from './harvests/harvests.module.js';
import { HealthModule } from './health/health.module.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { LivestockModule } from './livestock/livestock.module.js';
import { ParcelsModule } from './parcels/parcels.module.js';
import { StockModule } from './stock/stock.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { WeatherModule } from './weather/weather.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Without Docker, the API reads the .env file at the root of the repository.
      envFilePath: '../.env',
      validate: validateEnvironment,
    }),
    AuthModule,
    FarmsModule,
    InvitationsModule,
    ParcelsModule,
    LivestockModule,
    AnimalHealthModule,
    StockModule,
    TasksModule,
    HarvestsModule,
    AnalyticsModule,
    WeatherModule,
    AdminModule,
    HealthModule,
  ],
})
export class AppModule {}
