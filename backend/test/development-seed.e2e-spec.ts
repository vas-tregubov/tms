import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import {
  demoDrivers,
  demoId,
  demoRoutes,
} from '../src/infrastructure/database/development/demo-data';
import {
  DemoSeedConflict,
  seedDemoData,
} from '../src/infrastructure/database/development/seed';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import { RouteEntity } from '../src/modules/routes/route.entity';
import { TripsRepository } from '../src/modules/trips/trips.repository';
import { TripEntity } from '../src/modules/trips/trip.entity';

const directory = resolve(
  __dirname,
  '../src/infrastructure/database/migrations',
);
const migrations = readdirSync(directory)
  .filter((file) => /^\d{13}-[A-Za-z0-9]+\.ts$/.test(file))
  .map((file) => resolve(directory, file));
const tables = [
  'drivers',
  'vehicles',
  'points',
  'distribution_centers',
  'logistics_points',
  'routes',
  'trips',
  'trip_routes',
  'route_status_history',
  'trip_status_history',
];

describe('Development seed (isolated tms_test schema)', () => {
  const schema = `seed_test_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let owned = false;
  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Seed tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      migrations,
      extra: { options: `-c search_path=${schema},public` },
    });
    await source.initialize();
    const [identity] = await source.query<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    if (identity.name !== 'tms_test') throw new Error('Wrong test database');
    await source.query(`CREATE SCHEMA "${schema}"`);
    owned = true;
    await source.runMigrations();
  });
  beforeEach(async () => {
    // Only this suite's fixed table names in its verified, owned schema.
    await source.query(`TRUNCATE ${tables.join(', ')}`);
  });
  afterAll(async () => {
    try {
      if (owned) await source.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      if (source?.isInitialized) await source.destroy();
    }
  });
  const snapshot = async () => {
    const rows: Record<string, Record<string, unknown>[]> = {};
    for (const table of tables)
      rows[table] = await source.query<Record<string, unknown>[]>(
        `SELECT * FROM ${table} ORDER BY id`,
      );
    return rows;
  };

  it('refuses pending migrations before adding demo rows', async () => {
    await source.undoLastMigration();
    try {
      const before = await snapshot();
      await expect(seedDemoData(source)).rejects.toThrow('pending migrations');
      expect(await snapshot()).toEqual(before);
    } finally {
      await source.runMigrations();
    }
  });

  it('creates the demo graph and preserves all rows, edits, dates and sequences on retry', async () => {
    await seedDemoData(source);
    const rows = await snapshot();
    for (const [table, total] of Object.entries({
      drivers: 3,
      vehicles: 3,
      points: 6,
      distribution_centers: 2,
      logistics_points: 4,
      routes: 6,
      trips: 2,
      trip_routes: 3,
    }))
      expect(rows[table]).toHaveLength(total);
    expect(
      rows.routes.filter((route) => route.status === 'created'),
    ).toHaveLength(3);
    expect(
      rows.routes.filter((route) => route.status === 'assigned'),
    ).toHaveLength(3);
    const trips = await source.getRepository(TripEntity).find({
      relations: { memberships: true, driver: true, vehicle: true },
      order: { id: 'ASC' },
    });
    for (const [index, trip] of trips.entries()) {
      expect(trip.driverId).toBe(demoId(1, index + 1));
      expect(trip.vehicleId).toBe(demoId(2, index + 1));
      expect(trip.driver?.status).toBe('available');
      expect(trip.vehicle?.status).toBe('available');
      expect(
        trip.memberships
          .sort((a, b) => a.position - b.position)
          .map((member) => member.routeId),
      ).toEqual(index === 0 ? [demoId(5, 1)] : [demoId(5, 2), demoId(5, 3)]);
    }
    expect(trips[1].startsAt.toISOString().slice(0, 10)).not.toBe(
      trips[1].endsAt.toISOString().slice(0, 10),
    );
    await source.getRepository(DriverEntity).update(demoId(1, 1), {
      firstName: 'Developer edit',
      status: 'unavailable',
    });
    await source
      .getRepository(RouteEntity)
      .update(demoId(5, 4), { date: '2030-01-02', comment: 'Keep my note' });
    const edited = await snapshot();
    const sequenceQuery =
      'SELECT sequencename,last_value FROM pg_sequences WHERE schemaname=current_schema() ORDER BY sequencename';
    const sequences =
      await source.query<Record<string, unknown>[]>(sequenceQuery);
    await seedDemoData(source);
    expect(await snapshot()).toEqual(edited);
    expect(
      await source.query<Record<string, unknown>[]>(sequenceQuery),
    ).toEqual(sequences);
  });

  it('fills partial data and restores missing free records without replacing existing data', async () => {
    await source.getRepository(DriverEntity).insert({
      ...demoDrivers[0],
      id: demoId(1, 1),
      firstName: 'Existing driver',
    });
    await seedDemoData(source);
    const trips = await source
      .getRepository(TripEntity)
      .find({ order: { id: 'ASC' } });
    await source.getRepository(RouteEntity).delete(demoId(5, 4));
    await source.getRepository(DriverEntity).delete(demoId(1, 3));
    await seedDemoData(source);
    expect(await source.getRepository(DriverEntity).count()).toBe(3);
    expect(await source.getRepository(RouteEntity).count()).toBe(6);
    const driver = await source
      .getRepository(DriverEntity)
      .findOneByOrFail({ id: demoId(1, 1) });
    const route = await source
      .getRepository(RouteEntity)
      .findOneByOrFail({ id: demoId(5, 4) });
    expect(driver.firstName).toBe('Existing driver');
    expect(route.date).toBe(trips[0].startsAt.toISOString().slice(0, 10));
    expect(
      await source.getRepository(TripEntity).find({ order: { id: 'ASC' } }),
    ).toEqual(trips);
  });

  it('restores the original dates when only an offset demo Route survives', async () => {
    await seedDemoData(source);
    const before = await snapshot();
    const index = demoRoutes.findIndex((route) => route.day > 0);
    const survivingId = demoId(5, index + 1);
    await source.query(
      'TRUNCATE trips, trip_routes, trip_status_history, route_status_history',
    );
    await source.query('DELETE FROM routes WHERE id <> $1', [survivingId]);
    await source.getRepository(RouteEntity).update(survivingId, {
      status: 'created',
      comment: 'Keep surviving route',
    });
    const survivor = await source.getRepository(RouteEntity).findOneByOrFail({
      id: survivingId,
    });
    await seedDemoData(source);
    const restored = await snapshot();
    const intervals = (rows: Record<string, unknown>[]) =>
      rows.map(({ id, starts_at, ends_at }) => ({ id, starts_at, ends_at }));
    expect(intervals(restored.trips)).toEqual(intervals(before.trips));
    expect(restored.routes.map((route) => route.date)).toEqual(
      before.routes.map((route) => route.date),
    );
    const kept = await source.getRepository(RouteEntity).findOneByOrFail({
      id: survivingId,
    });
    expect(kept.date).toBe(survivor.date);
    expect(kept.comment).toBe(survivor.comment);
    await seedDemoData(source);
    expect(await snapshot()).toEqual(restored);
  });

  it('rolls back the whole graph when an existing resource prevents Trip creation', async () => {
    await source
      .getRepository(DriverEntity)
      .insert({ ...demoDrivers[0], id: demoId(1, 1), status: 'unavailable' });
    const before = await snapshot();
    // The conflict occurs after directory and Route inserts, exercising their
    // participation in the seed's outer transaction rather than SQL constraints.
    await expect(seedDemoData(source)).rejects.toThrow(
      'available demo resources',
    );
    expect(await snapshot()).toEqual(before);
  });

  it('refuses concurrent driver locks without aborting Trip creation and succeeds on retry', async () => {
    await seedDemoData(source);
    const before = await snapshot();
    const runner = source.createQueryRunner();
    await runner.connect();
    try {
      await runner.startTransaction();
      await runner.query("SET LOCAL statement_timeout = '2s'");
      await runner.query('SELECT id FROM drivers WHERE id = $1 FOR UPDATE', [
        demoId(1, 1),
      ]);
      // A separate pool connection bounds seed waits even if NOWAIT regresses.
      const seedRunner = source.createQueryRunner();
      await seedRunner.connect();
      try {
        await seedRunner.query("SET statement_timeout = '2s'");
        await expect(
          seedDemoData(
            Object.assign(Object.create(source) as DataSource, {
              transaction: seedRunner.manager.transaction.bind(
                seedRunner.manager,
              ),
            }),
          ),
        ).rejects.toMatchObject({
          constructor: DemoSeedConflict,
          message:
            'Development database is busy. Finish concurrent write operations and run db:seed again.',
        });
      } finally {
        await seedRunner.query('RESET statement_timeout');
        await seedRunner.release();
      }
      expect(await snapshot()).toEqual(before);
      const trip = await new TripsRepository(source).create(
        {
          driverId: demoId(1, 1),
          vehicleId: demoId(2, 3),
          routeIds: [demoId(5, 4)],
          startsAt: '2000-01-01T08:00:00Z',
          endsAt: '2000-01-01T09:00:00Z',
        },
        { id: randomUUID(), manager: runner.manager },
      );
      await runner.commitTransaction();
      expect(
        await source.getRepository(TripEntity).existsBy({ id: trip.id }),
      ).toBe(true);
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
    await seedDemoData(source);
    expect(await source.getRepository(TripEntity).count()).toBe(3);
  }, 10000);

  it('serializes concurrent runs without duplicate records or history', async () => {
    await Promise.all([seedDemoData(source), seedDemoData(source)]);
    const rows = await snapshot();
    expect(rows.drivers).toHaveLength(3);
    expect(rows.routes).toHaveLength(6);
    expect(rows.trips).toHaveLength(2);
    expect(rows.trip_routes).toHaveLength(3);
    expect(rows.trip_status_history).toHaveLength(2);
    expect(rows.route_status_history).toHaveLength(3);
  });
});
