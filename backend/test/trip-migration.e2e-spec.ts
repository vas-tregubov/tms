import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { SimplifyTripRouteAssignments1798761600000 } from '../src/infrastructure/database/migrations/1798761600000-SimplifyTripRouteAssignments';
import { RemoveDriverPhoneUniqueness1798848000000 } from '../src/infrastructure/database/migrations/1798848000000-RemoveDriverPhoneUniqueness';
import { CreateStatusHistory1798934400000 } from '../src/infrastructure/database/migrations/1798934400000-CreateStatusHistory';
import { EnsureStatusHistoryChecks1799020800000 } from '../src/infrastructure/database/migrations/1799020800000-EnsureStatusHistoryChecks';
import { TripResourceAssignment1799280000000 } from '../src/infrastructure/database/migrations/1799280000000-TripResourceAssignment';
import { RouteEntity } from '../src/modules/routes/route.entity';

describe('Trip migrations (isolated PostgreSQL schema)', () => {
  const schema = `trip_migration_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;

  afterAll(async () => {
    if (source?.isInitialized) {
      try {
        await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await source.destroy();
      }
    }
  });

  it('applies, reverts and reapplies the Trip migrations while preserving existing Route data', async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Trip migration checks require tms_test');
    const existing = [
      CreateRoutePersistence1795824000000,
      UnifyRoutePoints1796428800000,
    ];
    const tripMigrations = [
      CreateTripDirectories1796860800000,
      CreateTrips1796860801000,
      SimplifyTripRouteAssignments1798761600000,
      RemoveDriverPhoneUniqueness1798848000000,
      CreateStatusHistory1798934400000,
      EnsureStatusHistoryChecks1799020800000,
    ];
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: existing,
    });
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    // Seed the historical schema with historical SQL, independent of today's Entity fields.
    const pointId = randomUUID();
    await source.transaction(async (manager) => {
      await manager.query(
        "INSERT INTO points (id, type) VALUES ($1, 'distribution-center')",
        [pointId],
      );
      await manager.query(
        "INSERT INTO distribution_centers (id, name, address) VALUES ($1, 'Existing Depot', 'Existing address')",
        [pointId],
      );
    });
    const [route] = await source.query<
      { id: string; number: string; date: string }[]
    >(
      "INSERT INTO routes (date, start_point_id, end_point_id, start_time, end_time) VALUES ('2026-12-10', $1, $1, '09:00', '10:00') RETURNING id, number, date::text",
      [pointId],
    );
    await source.destroy();
    source.setOptions({
      migrations: [...existing, ...tripMigrations.slice(0, -1)],
    });
    await source.initialize();
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
    await source.query(`
      ALTER TABLE trip_status_history
        DROP CONSTRAINT trip_status_history_from_status_check,
        DROP CONSTRAINT trip_status_history_to_status_check,
        DROP CONSTRAINT trip_status_history_author_check;
      ALTER TABLE route_status_history
        DROP CONSTRAINT route_status_history_from_status_check,
        DROP CONSTRAINT route_status_history_to_status_check,
        DROP CONSTRAINT route_status_history_author_check;
    `);
    await source.destroy();
    source.setOptions({ migrations: [...existing, ...tripMigrations] });
    await source.initialize();
    await source.runMigrations();
    const historyChecks = await source.query<{ conname: string }[]>(
      "SELECT conname FROM pg_constraint WHERE conrelid IN ('trip_status_history'::regclass, 'route_status_history'::regclass) AND contype = 'c' ORDER BY conname",
    );
    expect(historyChecks.map(({ conname }) => conname)).toEqual([
      'route_status_history_author_check',
      'route_status_history_from_status_check',
      'route_status_history_to_status_check',
      'trip_status_history_author_check',
      'trip_status_history_from_status_check',
      'trip_status_history_to_status_check',
    ]);
    for (let index = 0; index < tripMigrations.length; index += 1)
      await source.undoLastMigration();
    expect(
      await source.getRepository(RouteEntity).findOneByOrFail({ id: route.id }),
    ).toMatchObject({
      number: route.number,
      status: 'created',
      date: route.date,
    });
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.trips`)).toBe(false);
      expect(await runner.hasTable(`${schema}.drivers`)).toBe(false);
      expect(await runner.hasTable(`${schema}.trip_status_history`)).toBe(
        false,
      );
      expect(await runner.hasTable(`${schema}.route_status_history`)).toBe(
        false,
      );
    } finally {
      await runner.release();
    }
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
    const schemaTables = await source.query<{ table_name: string }[]>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name IN ('trip_routes', 'trip_status_history', 'route_status_history') ORDER BY table_name",
      [schema],
    );
    expect(schemaTables.map(({ table_name }) => table_name)).toEqual([
      'route_status_history',
      'trip_routes',
      'trip_status_history',
    ]);
    const membershipColumns = await source.query<{ column_name: string }[]>(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'trip_routes' ORDER BY ordinal_position",
      [schema],
    );
    expect(membershipColumns.map(({ column_name }) => column_name)).toEqual([
      'id',
      'trip_id',
      'route_id',
      'position',
    ]);
    const phoneIndex = await source.query<{ indexname: string }[]>(
      'SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = $2 AND indexname = $3',
      [schema, 'drivers', 'drivers_current_phone'],
    );
    expect(phoneIndex).toHaveLength(0);
    const extension = await source.query<{ schema: string }[]>(
      "SELECT n.nspname AS schema FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'btree_gist'",
    );
    expect(extension).toEqual([{ schema: 'public' }]);
    // Apply the new migration to populated legacy Trips, preserving every row and history.
    const [driver] = await source.query<{ id: string }[]>(
      "INSERT INTO drivers (first_name, last_name, phone) VALUES ('Legacy', 'Driver', 'legacy') RETURNING id",
    );
    const [vehicle] = await source.query<{ id: string }[]>(
      "INSERT INTO vehicles (registration_number, type, max_weight_kg, max_volume_m3, status) VALUES ('LEGACY', 'Van', 1000, 10, 'available') RETURNING id",
    );
    await source.transaction(async (manager) => {
      const [trip] = await manager.query<{ id: string }[]>(
        "INSERT INTO trips (driver_id, vehicle_id, starts_at, ends_at) VALUES ($1, $2, '2026-12-10T10:00Z', '2026-12-10T12:00Z') RETURNING id",
        [driver.id, vehicle.id],
      );
      await manager.query(
        'INSERT INTO trip_routes (trip_id, route_id, position) VALUES ($1, $2, 1)',
        [trip.id, route.id],
      );
      await manager.query(
        "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, NULL, 'assigned', 'System')",
        [trip.id],
      );
    });
    const legacyTrips = await source.query<{ id: string }[]>(
      'SELECT * FROM trips ORDER BY id',
    );
    const legacyMemberships = await source.query<unknown[]>(
      'SELECT * FROM trip_routes ORDER BY id',
    );
    const legacyHistory = await source.query<unknown[]>(
      'SELECT * FROM trip_status_history ORDER BY id',
    );
    const assignment = new TripResourceAssignment1799280000000();
    const assignmentRunner = source.createQueryRunner();
    try {
      await assignment.up(assignmentRunner);
      expect(await source.query('SELECT * FROM trips ORDER BY id')).toEqual(
        legacyTrips,
      );
      expect(
        await source.query('SELECT * FROM trip_routes ORDER BY id'),
      ).toEqual(legacyMemberships);
      expect(
        await source.query('SELECT * FROM trip_status_history ORDER BY id'),
      ).toEqual(legacyHistory);
      await assignment.down(assignmentRunner);
      expect(await source.query('SELECT * FROM trips ORDER BY id')).toEqual(
        legacyTrips,
      );
      await assignment.up(assignmentRunner);
      // Clearing a resource is now possible, but advanced status still requires both.
      const [trip] = legacyTrips;
      await source.query(
        "UPDATE trips SET status = 'created', vehicle_id = NULL WHERE id = $1",
        [trip.id],
      );
      await expect(
        source.query("UPDATE trips SET status = 'intransit' WHERE id = $1", [
          trip.id,
        ]),
      ).rejects.toMatchObject({ driverError: { code: '23514' } });
      await expect(assignment.down(assignmentRunner)).rejects.toMatchObject({
        driverError: { code: '23502' },
      });
      expect(
        await source.query('SELECT vehicle_id FROM trips WHERE id = $1', [
          trip.id,
        ]),
      ).toEqual([{ vehicle_id: null }]);
      await source.query('UPDATE trips SET vehicle_id = $2 WHERE id = $1', [
        trip.id,
        vehicle.id,
      ]);
      await assignment.down(assignmentRunner);
      await assignment.up(assignmentRunner);
    } finally {
      await assignmentRunner.release();
    }
  }, 30_000);
});
