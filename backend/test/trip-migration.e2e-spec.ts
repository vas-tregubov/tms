import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { RouteEntity } from '../src/modules/routes/route.entity';
import { RoutesRepository } from '../src/modules/routes/routes.repository';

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
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: existing,
    });
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    const point = await new DistributionCentersRepository(source).create({
      name: 'Existing Depot',
      address: 'Existing address',
    });
    const route = await new RoutesRepository(source).create({
      date: '2026-12-10',
      startPoint: { type: 'distribution-center', id: point.id },
      endPoint: { type: 'distribution-center', id: point.id },
      startTime: '09:00',
      endTime: '10:00',
    });
    await source.destroy();
    source.setOptions({
      migrations: [
        ...existing,
        CreateTripDirectories1796860800000,
        CreateTrips1796860801000,
      ],
    });
    await source.initialize();
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
    await source.undoLastMigration();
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
    } finally {
      await runner.release();
    }
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
    const extension = await source.query<{ schema: string }[]>(
      "SELECT n.nspname AS schema FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'btree_gist'",
    );
    expect(extension).toEqual([{ schema: 'public' }]);
  }, 30_000);
});
