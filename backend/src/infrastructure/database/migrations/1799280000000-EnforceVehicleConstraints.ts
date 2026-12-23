import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceVehicleConstraints1799280000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      LOCK TABLE vehicles IN ACCESS EXCLUSIVE MODE;
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM vehicles WHERE max_weight_kg < 0 OR max_volume_m3 < 0) THEN
          RAISE EXCEPTION 'Vehicle migration requires nonnegative capacities; no records were changed';
        END IF;
        IF EXISTS (SELECT 1 FROM vehicles WHERE archived_at IS NULL GROUP BY lower(registration_number) HAVING count(*) > 1) THEN
          RAISE EXCEPTION 'Vehicle migration requires unique case-insensitive active registration numbers; no records were changed';
        END IF;
      END $$;
      ALTER TABLE vehicles ADD CONSTRAINT vehicles_weight_nonnegative CHECK (max_weight_kg >= 0),
        ADD CONSTRAINT vehicles_volume_nonnegative CHECK (max_volume_m3 >= 0);
      DROP INDEX vehicles_current_registration;
      CREATE UNIQUE INDEX vehicles_current_registration ON vehicles(lower(registration_number)) WHERE archived_at IS NULL;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`
      LOCK TABLE vehicles IN ACCESS EXCLUSIVE MODE;
      DROP INDEX vehicles_current_registration;
      CREATE UNIQUE INDEX vehicles_current_registration ON vehicles(registration_number) WHERE archived_at IS NULL;
      ALTER TABLE vehicles DROP CONSTRAINT vehicles_weight_nonnegative, DROP CONSTRAINT vehicles_volume_nonnegative;
    `);
  }
}
