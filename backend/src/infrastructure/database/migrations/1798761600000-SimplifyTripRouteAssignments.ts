import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SimplifyTripRouteAssignments1798761600000
  implements MigrationInterface
{
  name = 'SimplifyTripRouteAssignments1798761600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Drop released relationship rows and snapshots; Route and Trip status histories stay intact.
    await queryRunner.query(`
      DROP TRIGGER trip_routes_retain ON trip_routes;
      DROP FUNCTION retain_trip_assignment();
      DELETE FROM trip_routes WHERE released_at IS NOT NULL;
      DROP INDEX trip_routes_current_route;
      DROP INDEX trip_routes_current_position;
      DROP INDEX trip_routes_trip;
      DROP INDEX trip_routes_route;
      ALTER TABLE trip_routes
        DROP COLUMN route_snapshot,
        DROP COLUMN assigned_at,
        DROP COLUMN assigned_by,
        DROP COLUMN released_at,
        DROP COLUMN released_by,
        DROP COLUMN release_reason;
      CREATE UNIQUE INDEX trip_routes_route ON trip_routes(route_id);
      CREATE UNIQUE INDEX trip_routes_trip_position ON trip_routes(trip_id, position);
      CREATE OR REPLACE FUNCTION check_trip_composition() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE target uuid; removed timestamptz; has_members boolean;
      BEGIN
        IF TG_TABLE_NAME = 'trips' THEN target := COALESCE(NEW.id, OLD.id);
        ELSE target := COALESCE(NEW.trip_id, OLD.trip_id); END IF;
        SELECT deleted_at INTO removed FROM trips WHERE id = target;
        IF NOT FOUND THEN RETURN NULL; END IF;
        SELECT EXISTS(SELECT 1 FROM trip_routes WHERE trip_id = target) INTO has_members;
        IF (removed IS NULL AND NOT has_members) OR (removed IS NOT NULL AND has_members) THEN
          RAISE EXCEPTION 'Invalid Trip composition' USING ERRCODE = '23514';
        END IF;
        RETURN NULL;
      END $$;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback can rebuild current snapshots, but cannot restore discarded snapshot or release history.
    await queryRunner.query(`
      DROP INDEX trip_routes_route;
      DROP INDEX trip_routes_trip_position;
      ALTER TABLE trip_routes
        ADD COLUMN route_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
          CHECK (jsonb_typeof(route_snapshot) = 'object'),
        ADD COLUMN assigned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        ADD COLUMN assigned_by text NOT NULL DEFAULT 'System' CHECK (btrim(assigned_by) <> ''),
        ADD COLUMN released_at timestamptz,
        ADD COLUMN released_by text,
        ADD COLUMN release_reason text,
        ADD CHECK ((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR
          (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL AND isfinite(released_at) AND released_at >= assigned_at));
      UPDATE trip_routes membership
      SET route_snapshot = jsonb_build_object(
        'id', route.id,
        'number', route.number,
        'date', route.date::text,
        'startPoint', jsonb_build_object(
          'id', start_point.id,
          'type', start_point.type,
          'name', COALESCE(start_dc.name, start_lp.name)
        ),
        'endPoint', jsonb_build_object(
          'id', end_point.id,
          'type', end_point.type,
          'name', COALESCE(end_dc.name, end_lp.name)
        ),
        'startTime', left(route.start_time::text, 5),
        'endTime', left(route.end_time::text, 5),
        'comment', route.comment
      )
      FROM routes route
      JOIN points start_point ON start_point.id = route.start_point_id
      JOIN points end_point ON end_point.id = route.end_point_id
      LEFT JOIN distribution_centers start_dc ON start_dc.id = start_point.id
      LEFT JOIN logistics_points start_lp ON start_lp.id = start_point.id
      LEFT JOIN distribution_centers end_dc ON end_dc.id = end_point.id
      LEFT JOIN logistics_points end_lp ON end_lp.id = end_point.id
      WHERE membership.route_id = route.id;
      ALTER TABLE trip_routes
        ALTER COLUMN route_snapshot DROP DEFAULT,
        ALTER COLUMN assigned_by DROP DEFAULT;
      CREATE UNIQUE INDEX trip_routes_current_route ON trip_routes(route_id) WHERE released_at IS NULL;
      CREATE UNIQUE INDEX trip_routes_current_position ON trip_routes(trip_id, position) WHERE released_at IS NULL;
      CREATE INDEX trip_routes_trip ON trip_routes(trip_id);
      CREATE INDEX trip_routes_route ON trip_routes(route_id);
      CREATE OR REPLACE FUNCTION check_trip_composition() RETURNS trigger LANGUAGE plpgsql AS $$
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
    `);
  }
}
