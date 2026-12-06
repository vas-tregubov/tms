import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';

describe('Point registry migration (PostgreSQL)', () => {
  const schema = `point_migration_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Migration tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: [CreateRoutePersistence1795824000000],
    });
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    await source.destroy();
    source.setOptions({
      migrations: [
        CreateRoutePersistence1795824000000,
        UnifyRoutePoints1796428800000,
      ],
    });
    await source.initialize();
  });

  beforeEach(async () => {
    if (!(await source.showMigrations())) await source.undoLastMigration();
    await source.query(
      'TRUNCATE routes, distribution_centers, logistics_points',
    );
  });

  afterAll(async () => {
    if (source?.isInitialized) {
      try {
        await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await source.destroy();
      }
    }
  });

  it('preserves existing points, all endpoint combinations, Route facts and sequence through up/down', async () => {
    const dc = randomUUID();
    const lp = randomUUID();
    await source.query(
      `INSERT INTO distribution_centers (id, name, address, latitude, longitude, archived_at)
      VALUES ($1, 'Depot', 'Old address', 55, 37, '2026-01-01T00:00:00Z')`,
      [dc],
    );
    await source.query(
      `INSERT INTO logistics_points (id, name, address, schedule, status)
      VALUES ($1, 'Point', 'Point address', 'Daily', 'active')`,
      [lp],
    );
    for (const [start, end] of [
      [dc, dc],
      [dc, lp],
      [lp, dc],
      [lp, lp],
    ]) {
      await source.query(
        `INSERT INTO routes (date, start_distribution_center_id, start_logistics_point_id,
        end_distribution_center_id, end_logistics_point_id, start_time, end_time, status, comment)
        VALUES ('2026-11-02', $1, $2, $3, $4, '09:00', '10:30', 'completed', 'Keep history')`,
        [
          start === dc ? dc : null,
          start === lp ? lp : null,
          end === dc ? dc : null,
          end === lp ? lp : null,
        ],
      );
    }
    const before = await source.query<Record<string, unknown>[]>(
      'SELECT * FROM routes ORDER BY number',
    );
    const directories = await source.query<Record<string, unknown>[]>(
      'SELECT * FROM distribution_centers',
    );
    const logistics = await source.query<Record<string, unknown>[]>(
      'SELECT * FROM logistics_points',
    );
    const sequence = await source.query<Record<string, unknown>[]>(
      'SELECT last_value FROM route_number_seq',
    );
    await source.runMigrations();
    expect(await source.query('SELECT * FROM distribution_centers')).toEqual(
      directories,
    );
    expect(await source.query('SELECT * FROM logistics_points')).toEqual(
      logistics,
    );
    const after = await source.query<Record<string, unknown>[]>(
      'SELECT * FROM routes ORDER BY number',
    );
    expect(after).toEqual(
      before.map((row) => {
        const {
          start_distribution_center_id,
          start_logistics_point_id,
          end_distribution_center_id,
          end_logistics_point_id,
          ...facts
        } = row;
        return {
          ...facts,
          start_point_id:
            start_distribution_center_id ?? start_logistics_point_id,
          end_point_id: end_distribution_center_id ?? end_logistics_point_id,
        };
      }),
    );
    expect(
      await source.query('SELECT last_value FROM route_number_seq'),
    ).toEqual(sequence);
    expect(
      await source.query('SELECT id, type FROM points ORDER BY type'),
    ).toEqual([
      { id: dc, type: 'distribution-center' },
      { id: lp, type: 'logistics-point' },
    ]);
    await source.undoLastMigration();
    expect(await source.query('SELECT * FROM routes ORDER BY number')).toEqual(
      before,
    );
    expect(await source.query('SELECT * FROM distribution_centers')).toEqual(
      directories,
    );
    expect(await source.query('SELECT * FROM logistics_points')).toEqual(
      logistics,
    );
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
  });

  it('can revert a previously applied version without TRUNCATE protection', async () => {
    await source.runMigrations();
    // Reproduce the objects present before the migration body was corrected.
    await source.query(`
      DROP TRIGGER distribution_centers_truncate_specialization ON distribution_centers;
      DROP TRIGGER logistics_points_truncate_specialization ON logistics_points;
      DROP FUNCTION check_truncated_point_specializations();
    `);
    await source.undoLastMigration();
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.points`)).toBe(false);
      expect(
        await runner.hasColumn(
          `${schema}.routes`,
          'start_distribution_center_id',
        ),
      ).toBe(true);
    } finally {
      await runner.release();
    }
  });

  it('fails atomically on overlapping directory UUIDs without reassigning any Route', async () => {
    const id = randomUUID();
    await source.query(
      "INSERT INTO distribution_centers (id, name, address) VALUES ($1, 'Depot', 'Address')",
      [id],
    );
    await source.query(
      "INSERT INTO logistics_points (id, name, address, schedule, status) VALUES ($1, 'Point', 'Address', '', 'active')",
      [id],
    );
    await source.query(
      `INSERT INTO routes (date, start_distribution_center_id, end_logistics_point_id, start_time, end_time)
      VALUES ('2026-11-02', $1, $1, '09:00', '10:00')`,
      [id],
    );
    const before = await source.query<Record<string, unknown>[]>(
      'SELECT * FROM routes',
    );
    await expect(source.runMigrations()).rejects.toThrow(
      'Point UUID collision',
    );
    expect(await source.query('SELECT * FROM routes')).toEqual(before);
    expect(await source.query('SELECT id FROM distribution_centers')).toEqual([
      { id },
    ]);
    expect(await source.query('SELECT id FROM logistics_points')).toEqual([
      { id },
    ]);
    expect(await source.showMigrations()).toBe(true);
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.points`)).toBe(false);
    } finally {
      await runner.release();
    }
  });
});
