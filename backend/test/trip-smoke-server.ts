import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { SimplifyTripRouteAssignments1798761600000 } from '../src/infrastructure/database/migrations/1798761600000-SimplifyTripRouteAssignments';
import { RemoveDriverPhoneUniqueness1798848000000 } from '../src/infrastructure/database/migrations/1798848000000-RemoveDriverPhoneUniqueness';
import { CreateStatusHistory1798934400000 } from '../src/infrastructure/database/migrations/1798934400000-CreateStatusHistory';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { EnsureStatusHistoryChecks1799020800000 } from '../src/infrastructure/database/migrations/1799020800000-EnsureStatusHistoryChecks';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { TripResourceAssignment1799280000000 } from '../src/infrastructure/database/migrations/1799280000000-TripResourceAssignment';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import { RoutesRepository } from '../src/modules/routes/routes.repository';
import { TripEntity } from '../src/modules/trips/trip.entity';
import { VehicleEntity } from '../src/modules/vehicles/vehicle.entity';

const start = async () => {
  if (process.env.DB_NAME !== 'tms_test')
    throw new Error('Trip smoke server requires DB_NAME=tms_test');
  const options = createDatabaseOptions();
  if (options.type !== 'postgres' || options.database !== 'tms_test')
    throw new Error('Trip smoke server requires DB_NAME=tms_test');
  const schema = `trip_smoke_${randomUUID().replaceAll('-', '')}`;
  const source = new DataSource({
    ...options,
    schema,
    extra: { options: `-c search_path=${schema},public` },
    migrations: [
      CreateRoutePersistence1795824000000,
      UnifyRoutePoints1796428800000,
      CreateTripDirectories1796860800000,
      CreateTrips1796860801000,
      SimplifyTripRouteAssignments1798761600000,
      RemoveDriverPhoneUniqueness1798848000000,
      CreateStatusHistory1798934400000,
      EnsureStatusHistoryChecks1799020800000,
      UpdateDirectoryModel1799107200000,
      TripResourceAssignment1799280000000,
    ],
  });
  let stopping = false;
  let app: INestApplication | undefined;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    try {
      if (source.isInitialized)
        await source.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      try {
        if (app) await app.close();
      } finally {
        if (source.isInitialized) await source.destroy();
      }
    }
  };
  process.once('SIGINT', () => {
    void stop().then(() => process.exit(0));
  });
  process.once('SIGTERM', () => {
    void stop().then(() => process.exit(0));
  });
  try {
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    await source.getRepository(DriverEntity).save([
      {
        status: 'available',
        firstName: 'Иван',
        lastName: 'Тестовый',
        phone: '+70000000101',
      },
      {
        status: 'available',
        firstName: 'Пётр',
        lastName: 'Тестовый',
        phone: '+70000000102',
      },
    ]);
    await source.getRepository(VehicleEntity).save([
      {
        registrationNumber: 'SMOKE-1',
        type: 'Van',
        maxWeightKg: 1000,
        maxVolumeM3: 10,
        status: 'available',
      },
      {
        registrationNumber: 'SMOKE-2',
        type: 'Van',
        maxWeightKg: 1000,
        maxVolumeM3: 10,
        status: 'available',
      },
    ]);
    const point = await new DistributionCentersRepository(source).create({
      city: 'Test city',
      status: 'available',
      name: 'Smoke Depot',
      address: 'Test address',
    });
    for (let index = 0; index < 3; index += 1)
      await new RoutesRepository(source).create({
        date: '2026-12-10',
        startPoint: { type: 'distribution-center', id: point.id },
        endPoint: { type: 'distribution-center', id: point.id },
        startTime: '09:00',
        endTime: '10:00',
      });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DataSource)
      .useValue(source)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableCors({ origin: 'http://127.0.0.1:4173' });
    const smokeRoutes = app.getHttpAdapter().getInstance() as {
      post: (
        path: string,
        handler: (
          request: Request<{ id: string }>,
          response: Response,
        ) => Promise<void>,
      ) => void;
    };
    smokeRoutes.post(
      '/api/__smoke/trips/:id/start',
      async (request, response) => {
        const started = await source.transaction(async (manager) => {
          const result = await manager
            .getRepository(TripEntity)
            .update(
              { id: request.params.id, status: 'assigned' },
              { status: 'intransit' },
            );
          if (!result.affected) return false;
          await manager.query(
            "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, 'assigned', 'intransit', 'System')",
            [request.params.id],
          );
          return true;
        });
        response.sendStatus(started ? 204 : 409);
      },
    );
    await app.listen(55441, '127.0.0.1');
    console.log('Trip smoke API ready on 127.0.0.1:55441');
  } catch (error) {
    await stop();
    throw error;
  }
};

void start().catch(() => {
  console.error(
    'Trip smoke server failed. Check the test database configuration.',
  );
  process.exitCode = 1;
});
