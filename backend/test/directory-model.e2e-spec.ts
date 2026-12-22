import { randomUUID } from 'node:crypto';

import { DataSource, type MigrationInterface } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { SimplifyTripRouteAssignments1798761600000 } from '../src/infrastructure/database/migrations/1798761600000-SimplifyTripRouteAssignments';
import { RemoveDriverPhoneUniqueness1798848000000 } from '../src/infrastructure/database/migrations/1798848000000-RemoveDriverPhoneUniqueness';
import { CreateStatusHistory1798934400000 } from '../src/infrastructure/database/migrations/1798934400000-CreateStatusHistory';
import { EnsureStatusHistoryChecks1799020800000 } from '../src/infrastructure/database/migrations/1799020800000-EnsureStatusHistoryChecks';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { LogisticsPointsRepository } from '../src/modules/logistics-points/logistics-points.repository';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import { DriversRepository } from '../src/modules/drivers/drivers.repository';
import { VehiclesRepository } from '../src/modules/vehicles/vehicles.repository';

const historicalMigrations = [
  CreateRoutePersistence1795824000000,
  UnifyRoutePoints1796428800000,
  CreateTripDirectories1796860800000,
  CreateTrips1796860801000,
  SimplifyTripRouteAssignments1798761600000,
  RemoveDriverPhoneUniqueness1798848000000,
  CreateStatusHistory1798934400000,
  EnsureStatusHistoryChecks1799020800000,
];

describe('Directory model (isolated PostgreSQL schemas)', () => {
  const connections: { source: DataSource; schema: string }[] = [];
  const connect = async (finalized: boolean) => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Directory tests require tms_test');
    const schema = `directory_model_${randomUUID().replaceAll('-', '')}`;
    const source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: [
        ...historicalMigrations,
        ...(finalized ? [UpdateDirectoryModel1799107200000] : []),
      ],
    });
    await source.initialize();
    const [identity] = await source.query<{ database: string }[]>(
      'SELECT current_database() AS database',
    );
    if (identity.database !== 'tms_test') {
      await source.destroy();
      throw new Error('Wrong connected database');
    }
    await source.query<Record<string, unknown>[]>(`CREATE SCHEMA "${schema}"`);
    connections.push({ source, schema });
    await source.runMigrations();
    return source;
  };
  const apply = async (
    source: DataSource,
    migration: MigrationInterface,
    direction: 'up' | 'down' = 'up',
  ) => {
    await source.transaction(async (manager) => {
      await migration[direction](manager.queryRunner!);
    });
  };
  afterAll(async () => {
    for (const { source, schema } of connections) {
      if (source.isInitialized) {
        try {
          await source.query<Record<string, unknown>[]>(
            `DROP SCHEMA "${schema}" CASCADE`,
          );
        } finally {
          await source.destroy();
        }
      }
    }
  });

  const schemaSnapshot = async (source: DataSource) => ({
    columns: await source.query<Record<string, unknown>[]>(
      `SELECT table_name,column_name,data_type,is_nullable,column_default
       FROM information_schema.columns WHERE table_schema=current_schema() AND table_name <> 'migrations'
       ORDER BY table_name,ordinal_position`,
    ),
    constraints: await source.query<Record<string, unknown>[]>(
      `SELECT c.relname AS table_name,k.conname,pg_get_constraintdef(k.oid) AS definition,k.convalidated
       FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
       JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relname <> 'migrations'
       ORDER BY c.relname,k.conname`,
    ),
    indexes: await source.query<Record<string, unknown>[]>(
      `SELECT tablename,indexname,indexdef FROM pg_indexes
       WHERE schemaname=current_schema() AND tablename <> 'migrations' ORDER BY tablename,indexname`,
    ),
    sequences: await source.query<Record<string, unknown>[]>(
      `SELECT sequencename,data_type,start_value,min_value,max_value,increment_by,cycle,cache_size
       FROM pg_sequences WHERE schemaname=current_schema() ORDER BY sequencename`,
    ),
    functions: await source.query<Record<string, unknown>[]>(
      `SELECT p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p
       JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=current_schema() ORDER BY p.proname`,
    ),
  });

  const insertDirectory = async (
    source: DataSource,
    table: string,
    updated: boolean,
  ) => {
    if (table === 'drivers') {
      await source.query<
        Record<string, unknown>[]
      >(`INSERT INTO drivers (first_name,last_name,phone${updated ? ',status' : ''})
        VALUES ('Test','Driver','test'${updated ? ",'available'" : ''})`);
    } else if (table === 'vehicles') {
      await source.query<Record<string, unknown>[]>(
        "INSERT INTO vehicles (registration_number,type,max_weight_kg,max_volume_m3,status) VALUES ('TEST','Van',10,1,'available')",
      );
    } else {
      await source.transaction(async (manager) => {
        const [{ id }] = await manager.query<{ id: string }[]>(
          'INSERT INTO points (type) VALUES ($1) RETURNING id',
          [
            table === 'distribution_centers'
              ? 'distribution-center'
              : 'logistics-point',
          ],
        );
        const fields =
          table === 'logistics_points'
            ? ',schedule,status'
            : updated
              ? ',status'
              : '';
        const values =
          table === 'logistics_points'
            ? ",'Daily','available'"
            : updated
              ? ",'available'"
              : '';
        await manager.query(
          `INSERT INTO ${table} (id,name,address${fields}${updated ? ',city' : ''})
          VALUES ($1,'Test','Address'${values}${updated ? ",'City'" : ''})`,
          [id],
        );
      });
    }
  };

  it('runs up/down/up and restores all historical columns, constraints, defaults and objects', async () => {
    const source = await connect(false);
    const before = await schemaSnapshot(source);
    source.migrations.push(new UpdateDirectoryModel1799107200000());
    await source.runMigrations();
    expect(await schemaSnapshot(source)).not.toEqual(before);
    await source.undoLastMigration();
    expect(await schemaSnapshot(source)).toEqual(before);
    await source.runMigrations();
    expect(
      await source.query<Record<string, unknown>[]>(
        "SELECT count(*)::int AS total FROM information_schema.columns WHERE table_schema=current_schema() AND column_name='code'",
      ),
    ).toEqual([{ total: 4 }]);
  });

  it.each(['distribution_centers', 'logistics_points', 'drivers', 'vehicles'])(
    'refuses up and down on populated %s without changing schema or records',
    async (table) => {
      for (const updated of [false, true]) {
        const source = await connect(updated);
        await insertDirectory(source, table, updated);
        const beforeSchema = await schemaSnapshot(source);
        const beforeRows = await source.query<Record<string, unknown>[]>(
          `SELECT * FROM ${table}`,
        );
        await expect(
          apply(
            source,
            new UpdateDirectoryModel1799107200000(),
            updated ? 'down' : 'up',
          ),
        ).rejects.toThrow('requires empty directory tables');
        expect(await schemaSnapshot(source)).toEqual(beforeSchema);
        expect(
          await source.query<Record<string, unknown>[]>(
            `SELECT * FROM ${table}`,
          ),
        ).toEqual(beforeRows);
      }
    },
  );

  it('generates concurrent immutable public identities without reusing archived codes and grows past 9999', async () => {
    const source = await connect(true);
    const repository = source.getRepository(DriverEntity);
    const drivers = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        repository.save({
          firstName: 'First',
          lastName: `Last ${i}`,
          phone: 'shared',
          status: 'available' as const,
        }),
      ),
    );
    for (const [table, prefix] of [
      ['distribution_centers', 'РЦ'],
      ['logistics_points', 'ЛТ'],
      ['vehicles', 'ТС'],
    ]) {
      const codes = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          source.transaction(async (manager) => {
            if (table === 'vehicles') {
              const [row] = await manager.query<{ code: string }[]>(
                "INSERT INTO vehicles (registration_number,type,max_weight_kg,max_volume_m3,status) VALUES ($1,'Van',10,1,'available') RETURNING code",
                [`TEST-${i}`],
              );
              return row.code;
            }
            const [{ id }] = await manager.query<{ id: string }[]>(
              'INSERT INTO points (type) VALUES ($1) RETURNING id',
              [
                table === 'distribution_centers'
                  ? 'distribution-center'
                  : 'logistics-point',
              ],
            );
            const [row] = await manager.query<{ code: string }[]>(
              `INSERT INTO ${table} (id,name,address,city,status${table === 'logistics_points' ? ',schedule' : ''})
             VALUES ($1,'Test','Address','City','available'${table === 'logistics_points' ? ",'Daily'" : ''}) RETURNING code`,
              [id],
            );
            return row.code;
          }),
        ),
      );
      expect(new Set(codes).size).toBe(12);
      expect(
        codes.every((code) => new RegExp(`^${prefix}-[0-9]{4,}$`).test(code)),
      ).toBe(true);
      expect(codes).toContain(`${prefix}-0001`);
    }
    expect(new Set(drivers.map((row) => row.code)).size).toBe(12);
    expect(drivers.every((row) => /^В-\d{4,}$/.test(row.code))).toBe(true);
    await repository.update(drivers[0].id, { archivedAt: new Date() });
    await expect(
      repository.insert({
        firstName: 'Other',
        lastName: 'Driver',
        phone: 'shared',
        status: 'available',
        code: drivers[0].code,
      }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    await source.query<Record<string, unknown>[]>(
      "SELECT setval('driver_code_seq',9999,true)",
    );
    const next = await repository.save({
      firstName: 'Next',
      lastName: 'Driver',
      phone: 'shared',
      status: 'unavailable',
    });
    expect(next.code).toBe('В-10000');
    await source.query<Record<string, unknown>[]>(
      "INSERT INTO vehicles (registration_number,type,max_weight_kg,max_volume_m3,status) VALUES ('Independent','Van',10,1,'unavailable')",
    );
    expect(
      await source.query<Record<string, unknown>[]>(
        "SELECT code FROM vehicles WHERE registration_number='Independent'",
      ),
    ).toEqual([{ code: 'ТС-0013' }]);
    expect(
      (
        await new DriversRepository(source).findAll({
          page: 1,
          limit: 20,
          search: next.code,
        })
      ).items.map((row) => row.id),
    ).toEqual([next.id]);
    expect(
      (
        await new VehiclesRepository(source).findAll({
          page: 1,
          limit: 20,
          search: 'ТС-0001',
        })
      ).total,
    ).toBe(1);
  });

  it('normalizes cities through repositories while leaving SQL text validation to the backend', async () => {
    const source = await connect(true);
    for (const repository of [
      new DistributionCentersRepository(source),
      new LogisticsPointsRepository(source),
    ]) {
      const point = await repository.create({
        name: 'Point',
        city: ' \tSão  Paulo\n ',
        address: 'Address',
        schedule: 'Daily',
        status: 'available',
      });
      expect(point.city).toBe('São  Paulo');
      expect(point.code).toMatch(/^(РЦ|ЛТ)-[0-9]{4,}$/);
    }
    const constraints = await source.query<{ conname: string }[]>(
      `SELECT conname FROM pg_constraint WHERE connamespace=current_schema()::regnamespace
       AND conname IN ('distribution_centers_city_nonblank','logistics_points_city_nonblank')`,
    );
    expect(constraints).toEqual([]);
    for (const table of ['distribution_centers', 'logistics_points']) {
      await source.query(`UPDATE ${table} SET city=$1`, [' \t\n ']);
      expect(
        await source.query<{ city: string }[]>(`SELECT city FROM ${table}`),
      ).toEqual([{ city: ' \t\n ' }]);
      await expect(
        source.query(`UPDATE ${table} SET city=NULL`),
      ).rejects.toMatchObject({
        driverError: { code: '23502' },
      });
    }
  });

  it('rejects missing/null/unsupported statuses for all directories and requires point cities', async () => {
    const source = await connect(true);
    for (const [table, fields, values] of [
      ['drivers', 'first_name,last_name,phone', "'F','L','P'"],
      [
        'vehicles',
        'registration_number,type,max_weight_kg,max_volume_m3',
        "'NUMBER','Van',10,1",
      ],
    ]) {
      await expect(
        source.query(`INSERT INTO ${table} (${fields}) VALUES (${values})`),
      ).rejects.toMatchObject({ driverError: { code: '23502' } });
      for (const status of [null, 'active', '', 'AVAILABLE']) {
        await expect(
          source.query(
            `INSERT INTO ${table} (${fields},status) VALUES (${values},$1)`,
            [status],
          ),
        ).rejects.toMatchObject({
          driverError: { code: status === null ? '23502' : '23514' },
        });
      }
    }
    for (const [table, type, extraFields, extraValues] of [
      ['distribution_centers', 'distribution-center', '', ''],
      ['logistics_points', 'logistics-point', ',schedule', ",'Daily'"],
    ]) {
      for (const [city, status, error] of [
        [null, 'available', '23502'],
        ['City', null, '23502'],
        ['City', 'active', '23514'],
      ]) {
        await expect(
          source.transaction(async (manager) => {
            const [{ id }] = await manager.query<{ id: string }[]>(
              'INSERT INTO points (type) VALUES ($1) RETURNING id',
              [type],
            );
            await manager.query(
              `INSERT INTO ${table} (id,name,address,city,status${extraFields}) VALUES ($1,'Name','Address',$2,$3${extraValues})`,
              [id, city, status],
            );
          }),
        ).rejects.toMatchObject({ driverError: { code: error } });
      }
    }
    const defaults = await source.query<{ column_default: string | null }[]>(
      "SELECT column_default FROM information_schema.columns WHERE table_schema=current_schema() AND table_name IN ('drivers','vehicles','distribution_centers','logistics_points') AND column_name='status'",
    );
    expect(defaults).toEqual(
      Array.from({ length: 4 }, () => ({ column_default: null })),
    );
    const [{ id }] = await source.query<{ id: string }[]>(
      "INSERT INTO drivers (first_name,last_name,phone,status) VALUES ('F','L','P','available') RETURNING id",
    );
    await source.query<Record<string, unknown>[]>(
      "UPDATE drivers SET status='unavailable' WHERE id=$1",
      [id],
    );
    expect(
      await source.query<Record<string, unknown>[]>(
        'SELECT status FROM drivers WHERE id=$1',
        [id],
      ),
    ).toEqual([{ status: 'unavailable' }]);
  });
});
