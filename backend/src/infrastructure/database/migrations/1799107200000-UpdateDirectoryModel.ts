import type { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateDirectoryModel1799107200000 implements MigrationInterface {
  private async requireEmptyDirectories(runner: QueryRunner): Promise<void> {
    // Keep the emptiness check and DDL atomic with respect to concurrent writers.
    await runner.query(
      'LOCK TABLE distribution_centers, logistics_points, drivers, vehicles IN ACCESS EXCLUSIVE MODE',
    );
    await runner.query(`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM distribution_centers) OR EXISTS (SELECT 1 FROM logistics_points)
        OR EXISTS (SELECT 1 FROM drivers) OR EXISTS (SELECT 1 FROM vehicles) THEN
        RAISE EXCEPTION 'Directory model migration requires empty directory tables; no records were changed';
      END IF;
    END $$`);
  }

  async up(runner: QueryRunner): Promise<void> {
    await this.requireEmptyDirectories(runner);
    for (const [table, singular, prefix] of [
      ['distribution_centers', 'distribution_center', 'РЦ'],
      ['logistics_points', 'logistics_point', 'ЛТ'],
      ['drivers', 'driver', 'В'],
      ['vehicles', 'vehicle', 'ТС'],
    ]) {
      // Fixed migration constants, never external input. Follow Route/Trip numbering.
      await runner.query(`
        CREATE SEQUENCE ${singular}_code_seq AS bigint NO CYCLE;
        CREATE FUNCTION next_${singular}_code() RETURNS text LANGUAGE sql VOLATILE AS $$
          SELECT '${prefix}-' || lpad(n::text, greatest(4, length(n::text)), '0')
          FROM nextval('${singular}_code_seq') AS n
        $$;
        ALTER TABLE ${table} ADD COLUMN code text NOT NULL DEFAULT next_${singular}_code(),
          ADD CONSTRAINT ${table}_code_unique UNIQUE (code);
      `);
    }
    await runner.query(`
      ALTER TABLE distribution_centers ADD COLUMN city text NOT NULL, ADD COLUMN status text NOT NULL;
      ALTER TABLE logistics_points ADD COLUMN city text NOT NULL;
      ALTER TABLE drivers ADD COLUMN status text NOT NULL;
    `);
    for (const table of [
      'distribution_centers',
      'logistics_points',
      'drivers',
      'vehicles',
    ]) {
      await runner.query(`ALTER TABLE ${table} ADD CONSTRAINT ${table}_directory_status
        CHECK (status IN ('available', 'unavailable'))`);
    }
    for (const table of ['distribution_centers', 'logistics_points']) {
      await runner.query(`ALTER TABLE ${table} ADD CONSTRAINT ${table}_city_nonblank
        CHECK (btrim(city) <> '')`);
    }
  }

  async down(runner: QueryRunner): Promise<void> {
    await this.requireEmptyDirectories(runner);
    for (const [table, singular] of [
      ['distribution_centers', 'distribution_center'],
      ['logistics_points', 'logistics_point'],
      ['drivers', 'driver'],
      ['vehicles', 'vehicle'],
    ]) {
      await runner.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_directory_status, DROP COLUMN code;
        DROP FUNCTION next_${singular}_code(); DROP SEQUENCE ${singular}_code_seq;`);
    }
    await runner.query(`ALTER TABLE distribution_centers DROP COLUMN city, DROP COLUMN status;
      ALTER TABLE logistics_points DROP COLUMN city; ALTER TABLE drivers DROP COLUMN status;`);
  }
}
