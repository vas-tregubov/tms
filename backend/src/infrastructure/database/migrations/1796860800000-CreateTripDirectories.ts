import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTripDirectories1796860800000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE drivers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        first_name text NOT NULL CHECK (btrim(first_name) <> ''),
        last_name text NOT NULL CHECK (btrim(last_name) <> ''),
        middle_name text,
        phone text NOT NULL CHECK (btrim(phone) <> ''),
        archived_at timestamptz
      );
      CREATE UNIQUE INDEX drivers_current_phone ON drivers(phone) WHERE archived_at IS NULL;
      CREATE TABLE vehicles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        registration_number text NOT NULL CHECK (btrim(registration_number) <> ''),
        type text NOT NULL CHECK (btrim(type) <> ''),
        max_weight_kg integer NOT NULL,
        max_volume_m3 numeric NOT NULL CHECK (max_volume_m3 NOT IN ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)),
        status text NOT NULL CHECK (btrim(status) <> ''),
        archived_at timestamptz
      );
      CREATE UNIQUE INDEX vehicles_current_registration ON vehicles(registration_number) WHERE archived_at IS NULL;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE vehicles; DROP TABLE drivers;');
  }
}
