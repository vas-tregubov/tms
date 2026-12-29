import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { createDatabaseOptions } from './infrastructure/database/database.config';
import { ApiExceptionFilter } from './infrastructure/http/api-exception.filter';
import { createRequestValidationPipe } from './infrastructure/http/request-validation.pipe';
import { DistributionCentersModule } from './modules/distribution-centers/distribution-centers.module';
import { DriversModule } from './modules/drivers/drivers.module';
import { LogisticsPointsModule } from './modules/logistics-points/logistics-points.module';
import { PointsModule } from './modules/points/points.module';
import { RoutesModule } from './modules/routes/routes.module';
import { TripsModule } from './modules/trips/trips.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';

@Module({
  imports: [
    PointsModule,
    RoutesModule,
    DistributionCentersModule,
    DriversModule,
    LogisticsPointsModule,
    VehiclesModule,
    TripsModule,
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...createDatabaseOptions(), retryAttempts: 1 }),
    }),
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createRequestValidationPipe },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
