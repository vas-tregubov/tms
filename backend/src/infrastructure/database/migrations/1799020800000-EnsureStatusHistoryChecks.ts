import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnsureStatusHistoryChecks1799020800000 implements MigrationInterface {
  name = 'EnsureStatusHistoryChecks1799020800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'trip_status_history'::regclass
            AND conname = 'trip_status_history_from_status_check'
        ) THEN
          ALTER TABLE trip_status_history ADD CONSTRAINT trip_status_history_from_status_check
            CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed'));
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'trip_status_history'::regclass
            AND conname = 'trip_status_history_to_status_check'
        ) THEN
          ALTER TABLE trip_status_history ADD CONSTRAINT trip_status_history_to_status_check
            CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed'));
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'trip_status_history'::regclass
            AND conname = 'trip_status_history_author_check'
        ) THEN
          ALTER TABLE trip_status_history ADD CONSTRAINT trip_status_history_author_check
            CHECK (btrim(author) <> '');
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'route_status_history'::regclass
            AND conname = 'route_status_history_from_status_check'
        ) THEN
          ALTER TABLE route_status_history ADD CONSTRAINT route_status_history_from_status_check
            CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed'));
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'route_status_history'::regclass
            AND conname = 'route_status_history_to_status_check'
        ) THEN
          ALTER TABLE route_status_history ADD CONSTRAINT route_status_history_to_status_check
            CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed'));
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'route_status_history'::regclass
            AND conname = 'route_status_history_author_check'
        ) THEN
          ALTER TABLE route_status_history ADD CONSTRAINT route_status_history_author_check
            CHECK (btrim(author) <> '');
        END IF;
      END $$;
    `);
  }

  async down(): Promise<void> {
    // Keep these baseline constraints when reverting the compatibility repair.
  }
}
