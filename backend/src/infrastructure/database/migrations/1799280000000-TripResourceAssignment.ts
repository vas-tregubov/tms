import type { MigrationInterface, QueryRunner } from 'typeorm';

export class TripResourceAssignment1799280000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE trips
        ALTER COLUMN driver_id DROP NOT NULL,
        ALTER COLUMN vehicle_id DROP NOT NULL,
        ALTER COLUMN status SET DEFAULT 'created',
        ADD CONSTRAINT trips_status_resources CHECK (
          status = 'created' OR (driver_id IS NOT NULL AND vehicle_id IS NOT NULL)
        );
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    // Refuse rollback when planned Trips exist; never delete or invent resources.
    await runner.query(`
      ALTER TABLE trips
        ALTER COLUMN driver_id SET NOT NULL,
        ALTER COLUMN vehicle_id SET NOT NULL,
        ALTER COLUMN status SET DEFAULT 'assigned',
        DROP CONSTRAINT trips_status_resources;
    `);
  }
}
