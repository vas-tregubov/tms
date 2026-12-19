import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStatusHistory1798934400000 implements MigrationInterface {
  name = 'CreateStatusHistory1798934400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS trip_status_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
        from_status text CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed')),
        to_status text NOT NULL CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed')),
        occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        author text NOT NULL CHECK (btrim(author) <> ''),
        comment text
      );
      CREATE INDEX IF NOT EXISTS trip_history_order ON trip_status_history(trip_id, occurred_at, id);
      CREATE TABLE IF NOT EXISTS route_status_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        route_id uuid NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
        from_status text CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed')),
        to_status text NOT NULL CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed')),
        occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        author text NOT NULL CHECK (btrim(author) <> ''),
        comment text
      );
      CREATE INDEX IF NOT EXISTS route_history_order ON route_status_history(route_id, occurred_at, id);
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
      CREATE OR REPLACE FUNCTION retain_status_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Status history is append-only' USING ERRCODE = '23514'; END $$;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trip_history_retain' AND tgrelid = 'trip_status_history'::regclass AND NOT tgisinternal) THEN
          CREATE TRIGGER trip_history_retain BEFORE UPDATE OR DELETE ON trip_status_history
            FOR EACH ROW EXECUTE FUNCTION retain_status_history();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'route_history_retain' AND tgrelid = 'route_status_history'::regclass AND NOT tgisinternal) THEN
          CREATE TRIGGER route_history_retain BEFORE UPDATE OR DELETE ON route_status_history
            FOR EACH ROW EXECUTE FUNCTION retain_status_history();
        END IF;
      END $$;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE route_status_history;
      DROP TABLE trip_status_history;
      DROP FUNCTION retain_status_history();
    `);
  }
}
