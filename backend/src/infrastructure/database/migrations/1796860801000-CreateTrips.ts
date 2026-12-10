import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTrips1796860801000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
      CREATE SEQUENCE trip_number_seq AS bigint NO CYCLE;
      CREATE FUNCTION next_trip_number() RETURNS text LANGUAGE sql VOLATILE AS $$
        SELECT 'TR-' || lpad(n::text, greatest(6, length(n::text)), '0')
        FROM nextval('trip_number_seq') AS n
      $$;
      CREATE TABLE trips (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number text NOT NULL UNIQUE DEFAULT next_trip_number(),
        driver_id uuid NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
        vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
        starts_at timestamptz NOT NULL,
        ends_at timestamptz NOT NULL,
        status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('created', 'assigned', 'intransit', 'completed')),
        comment text,
        deleted_at timestamptz,
        CONSTRAINT trips_interval CHECK (isfinite(starts_at) AND isfinite(ends_at) AND ends_at > starts_at),
        CONSTRAINT trips_driver_overlap EXCLUDE USING gist (driver_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (deleted_at IS NULL),
        CONSTRAINT trips_vehicle_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (deleted_at IS NULL)
      );
      CREATE INDEX trips_start ON trips(starts_at) WHERE deleted_at IS NULL;
      CREATE TABLE trip_routes (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
        route_id uuid NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
        position integer NOT NULL CHECK (position > 0),
        route_snapshot jsonb NOT NULL CHECK (jsonb_typeof(route_snapshot) = 'object'),
        assigned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        assigned_by text NOT NULL CHECK (btrim(assigned_by) <> ''),
        released_at timestamptz,
        released_by text,
        release_reason text,
        CHECK ((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR
          (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL AND isfinite(released_at) AND released_at >= assigned_at))
      );
      CREATE UNIQUE INDEX trip_routes_current_route ON trip_routes(route_id) WHERE released_at IS NULL;
      CREATE UNIQUE INDEX trip_routes_current_position ON trip_routes(trip_id, position) WHERE released_at IS NULL;
      CREATE INDEX trip_routes_trip ON trip_routes(trip_id);
      CREATE INDEX trip_routes_route ON trip_routes(route_id);
      CREATE FUNCTION check_trip_composition() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE target uuid; removed timestamptz; has_members boolean;
      BEGIN
        IF TG_TABLE_NAME = 'trips' THEN target := COALESCE(NEW.id, OLD.id);
        ELSE target := COALESCE(NEW.trip_id, OLD.trip_id); END IF;
        SELECT deleted_at INTO removed FROM trips WHERE id = target;
        IF NOT FOUND THEN RETURN NULL; END IF;
        SELECT EXISTS(SELECT 1 FROM trip_routes WHERE trip_id = target AND released_at IS NULL) INTO has_members;
        IF (removed IS NULL AND NOT has_members) OR (removed IS NOT NULL AND has_members) THEN
          RAISE EXCEPTION 'Invalid Trip composition' USING ERRCODE = '23514';
        END IF;
        RETURN NULL;
      END $$;
      CREATE CONSTRAINT TRIGGER trips_composition AFTER INSERT OR UPDATE ON trips
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_trip_composition();
      CREATE CONSTRAINT TRIGGER trip_routes_composition AFTER INSERT OR UPDATE OR DELETE ON trip_routes
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_trip_composition();
      CREATE FUNCTION retain_trip_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION 'Assignment history cannot be deleted' USING ERRCODE = '23514';
        END IF;
        IF OLD.released_at IS NOT NULL AND NEW IS DISTINCT FROM OLD THEN
          RAISE EXCEPTION 'Released assignment facts cannot be rewritten' USING ERRCODE = '23514';
        END IF;
        IF (NEW.trip_id, NEW.route_id, NEW.route_snapshot, NEW.assigned_at, NEW.assigned_by)
          IS DISTINCT FROM (OLD.trip_id, OLD.route_id, OLD.route_snapshot, OLD.assigned_at, OLD.assigned_by) THEN
          RAISE EXCEPTION 'Assignment facts cannot be rewritten' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER trip_routes_retain BEFORE UPDATE OR DELETE ON trip_routes FOR EACH ROW EXECUTE FUNCTION retain_trip_assignment();
      CREATE TABLE trip_status_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
        from_status text CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed')),
        to_status text NOT NULL CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed')),
        occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        author text NOT NULL,
        comment text
      );
      CREATE INDEX trip_history_order ON trip_status_history(trip_id, occurred_at, id);
      CREATE TABLE route_status_history (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        route_id uuid NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
        from_status text CHECK (from_status IN ('created', 'assigned', 'intransit', 'completed')),
        to_status text NOT NULL CHECK (to_status IN ('created', 'assigned', 'intransit', 'completed')),
        occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        author text NOT NULL,
        comment text
      );
      CREATE INDEX route_history_order ON route_status_history(route_id, occurred_at, id);
      CREATE FUNCTION retain_status_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Status history is append-only' USING ERRCODE = '23514'; END $$;
      CREATE TRIGGER trip_history_retain BEFORE UPDATE OR DELETE ON trip_status_history FOR EACH ROW EXECUTE FUNCTION retain_status_history();
      CREATE TRIGGER route_history_retain BEFORE UPDATE OR DELETE ON route_status_history FOR EACH ROW EXECUTE FUNCTION retain_status_history();
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`
      DROP TABLE route_status_history; DROP TABLE trip_status_history;
      DROP FUNCTION retain_status_history();
      DROP TABLE trip_routes; DROP TABLE trips;
      DROP FUNCTION retain_trip_assignment(); DROP FUNCTION check_trip_composition();
      DROP FUNCTION next_trip_number(); DROP SEQUENCE trip_number_seq;
    `);
    // btree_gist belongs to the database and may be used by other schemas.
  }
}
