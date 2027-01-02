import { DataSource, In, MigrationExecutor, QueryFailedError } from 'typeorm';

import { DistributionCenterEntity } from '../../../modules/distribution-centers/distribution-center.entity';
import { DistributionCentersRepository } from '../../../modules/distribution-centers/distribution-centers.repository';
import { DriverEntity } from '../../../modules/drivers/driver.entity';
import { LogisticsPointEntity } from '../../../modules/logistics-points/logistics-point.entity';
import { LogisticsPointsRepository } from '../../../modules/logistics-points/logistics-points.repository';
import { PointEntity } from '../../../modules/points/point.entity';
import { RouteEntity } from '../../../modules/routes/route.entity';
import { RoutesRepository } from '../../../modules/routes/routes.repository';
import { TripEntity } from '../../../modules/trips/trip.entity';
import { TripsRepository } from '../../../modules/trips/trips.repository';
import { VehicleEntity } from '../../../modules/vehicles/vehicle.entity';
import {
  demoCenters,
  demoDrivers,
  demoId,
  demoLogisticsPoints,
  demoRoutes,
  demoTrips,
  demoVehicles,
} from './demo-data';

export class DemoSeedConflict extends Error {}

// Internal operation: callers own connection safety. The public CLI never accepts
// a database/schema override; E2E calls this against its verified tms_test schema.
export const seedDemoData = async (source: DataSource): Promise<void> => {
  await source
    .transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(258, 1)');
      const executor = new MigrationExecutor(source, manager.queryRunner);
      const executed = await executor.getExecutedMigrations();
      const known = new Set(
        source.migrations.map(
          (migration) => migration.name ?? migration.constructor.name,
        ),
      );
      if (
        !known.size ||
        executed.some((migration) => !known.has(migration.name)) ||
        (await executor.getPendingMigrations()).length
      )
        throw new DemoSeedConflict(
          'Apply pending migrations with db:setup before db:seed.',
        );
      // A short local-only seed operation must not race with application edits or
      // inserts into previously missing UUIDs. Locks are released on commit/rollback.
      await manager.query(
        'LOCK TABLE points, distribution_centers, logistics_points, drivers, vehicles, routes, trips, trip_routes IN EXCLUSIVE MODE NOWAIT',
      );
      const existingTrips = await manager.getRepository(TripEntity).find({
        where: { id: In(demoTrips.map((_, index) => demoId(6, index + 1))) },
        order: { id: 'ASC' },
      });
      const existingRoutes = await manager.getRepository(RouteEntity).find({
        where: {
          id: In(demoRoutes.map((_, index) => demoId(5, index + 1))),
        },
        order: { id: 'ASC' },
      });
      let baseDate =
        existingTrips[0]?.startsAt.toISOString().slice(0, 10) ??
        existingRoutes[0]?.date ??
        new Date().toISOString().slice(0, 10);
      const day = (offset: number) =>
        new Date(Date.parse(baseDate + 'T00:00:00Z') + offset * 86400000)
          .toISOString()
          .slice(0, 10);
      if (!existingTrips.length && existingRoutes.length) {
        const routeIndex = demoRoutes.findIndex(
          (_, index) => demoId(5, index + 1) === existingRoutes[0].id,
        );
        baseDate = day(-demoRoutes[routeIndex].day);
      }
      const ensureAvailable = (
        record: { status: string; archivedAt: Date | null } | null,
      ) => {
        if (!record || record.archivedAt || record.status !== 'available')
          throw new DemoSeedConflict(
            'A missing demo Trip needs active, available demo resources and points. Existing records were not changed.',
          );
      };
      for (const [index, input] of demoDrivers.entries()) {
        const id = demoId(1, index + 1);
        if (!(await manager.getRepository(DriverEntity).existsBy({ id })))
          await manager.getRepository(DriverEntity).insert({ id, ...input });
      }
      for (const [index, input] of demoVehicles.entries()) {
        const id = demoId(2, index + 1);
        if (!(await manager.getRepository(VehicleEntity).existsBy({ id })))
          await manager.getRepository(VehicleEntity).insert({ id, ...input });
      }
      for (const [index, input] of demoCenters.entries()) {
        const id = demoId(3, index + 1);
        if (
          await manager.getRepository(DistributionCenterEntity).existsBy({ id })
        )
          continue;
        if (await manager.getRepository(PointEntity).existsBy({ id }))
          throw new DemoSeedConflict(
            'A demo Point UUID already has a different specialization.',
          );
        await new DistributionCentersRepository(source).create(input, {
          id,
          manager,
        });
      }
      for (const [index, input] of demoLogisticsPoints.entries()) {
        const id = demoId(4, index + 1);
        if (await manager.getRepository(LogisticsPointEntity).existsBy({ id }))
          continue;
        if (await manager.getRepository(PointEntity).existsBy({ id }))
          throw new DemoSeedConflict(
            'A demo Point UUID already has a different specialization.',
          );
        await new LogisticsPointsRepository(source).create(input, {
          id,
          manager,
        });
      }
      for (const [index, input] of demoRoutes.entries()) {
        const id = demoId(5, index + 1);
        if (await manager.getRepository(RouteEntity).existsBy({ id })) continue;
        ensureAvailable(
          await manager
            .getRepository(DistributionCenterEntity)
            .findOneBy({ id: demoId(3, 1) }),
        );
        ensureAvailable(
          await manager
            .getRepository(LogisticsPointEntity)
            .findOneBy({ id: input.endPointId }),
        );
        await new RoutesRepository(source).create(
          {
            date: day(input.day),
            startPoint: { type: 'distribution-center', id: demoId(3, 1) },
            endPoint: { type: 'logistics-point', id: input.endPointId },
            startTime: input.startTime,
            endTime: input.endTime,
            comment: 'Development demo route',
          },
          { id, manager },
        );
      }
      for (const [index, input] of demoTrips.entries()) {
        const id = demoId(6, index + 1);
        if (await manager.getRepository(TripEntity).existsBy({ id })) continue;
        const { driverId, vehicleId } = input;
        const routeIds = [...input.routeIds];
        ensureAvailable(
          await manager.getRepository(DriverEntity).findOneBy({ id: driverId }),
        );
        ensureAvailable(
          await manager
            .getRepository(VehicleEntity)
            .findOneBy({ id: vehicleId }),
        );
        for (const route of await manager
          .getRepository(RouteEntity)
          .findBy({ id: In(routeIds) })) {
          for (const pointId of [route.startPointId, route.endPointId]) {
            const point = await manager
              .getRepository(PointEntity)
              .findOneByOrFail({ id: pointId });
            ensureAvailable(
              point.type === 'distribution-center'
                ? await manager
                    .getRepository(DistributionCenterEntity)
                    .findOneBy({ id: point.id })
                : await manager
                    .getRepository(LogisticsPointEntity)
                    .findOneBy({ id: point.id }),
            );
          }
        }
        await new TripsRepository(source).create(
          {
            driverId,
            vehicleId,
            routeIds,
            startsAt: `${day(0)}T${input.startTime}:00Z`,
            endsAt: `${day(input.endDay)}T${input.endTime}:00Z`,
            comment: 'Development demo trip',
          },
          { id, manager },
        );
      }
    })
    .catch((error: unknown) => {
      if (error instanceof QueryFailedError) {
        const details = error.driverError as {
          code?: string;
          constraint?: string;
        };
        if (
          details.code === '23505' &&
          details.constraint === 'vehicles_current_registration'
        )
          throw new DemoSeedConflict(
            'Demo registration numbers conflict with existing active vehicles. Seed rows were rolled back.',
          );
        if (details.code === '55P03' && error.query.startsWith('LOCK TABLE '))
          throw new DemoSeedConflict(
            'Development database is busy. Finish concurrent write operations and run db:seed again.',
          );
        if (details.code === '23P01')
          throw new DemoSeedConflict(
            'Demo resources overlap an existing Trip. Seed rows were rolled back; existing Trips were preserved.',
          );
      }
      throw error;
    });
};
