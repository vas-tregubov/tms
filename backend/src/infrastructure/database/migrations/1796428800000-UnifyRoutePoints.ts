import type { MigrationInterface, QueryRunner } from 'typeorm';

export class UnifyRoutePoints1796428800000 implements MigrationInterface {
  name = 'UnifyRoutePoints1796428800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      LOCK TABLE distribution_centers, logistics_points, routes IN ACCESS EXCLUSIVE MODE;
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM distribution_centers dc JOIN logistics_points lp USING (id)) THEN
          RAISE EXCEPTION 'Point UUID collision between directories; resolve identities explicitly before migration';
        END IF;
      END $$;
      CREATE TABLE points (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        type text NOT NULL CONSTRAINT points_type CHECK (type IN ('distribution-center', 'logistics-point'))
      );
      INSERT INTO points (id, type) SELECT id, 'distribution-center' FROM distribution_centers;
      INSERT INTO points (id, type) SELECT id, 'logistics-point' FROM logistics_points;
      ALTER TABLE distribution_centers ALTER COLUMN id DROP DEFAULT,
        ADD CONSTRAINT distribution_centers_point_fk FOREIGN KEY (id) REFERENCES points(id) ON DELETE RESTRICT;
      ALTER TABLE logistics_points ALTER COLUMN id DROP DEFAULT,
        ADD CONSTRAINT logistics_points_point_fk FOREIGN KEY (id) REFERENCES points(id) ON DELETE RESTRICT;
      ALTER TABLE routes ADD COLUMN start_point_id uuid, ADD COLUMN end_point_id uuid;
      UPDATE routes SET start_point_id = COALESCE(start_distribution_center_id, start_logistics_point_id),
        end_point_id = COALESCE(end_distribution_center_id, end_logistics_point_id);
      ALTER TABLE routes ALTER COLUMN start_point_id SET NOT NULL, ALTER COLUMN end_point_id SET NOT NULL,
        ADD CONSTRAINT routes_start_point_fk FOREIGN KEY (start_point_id) REFERENCES points(id) ON DELETE RESTRICT,
        ADD CONSTRAINT routes_end_point_fk FOREIGN KEY (end_point_id) REFERENCES points(id) ON DELETE RESTRICT,
        DROP COLUMN start_distribution_center_id, DROP COLUMN start_logistics_point_id,
        DROP COLUMN end_distribution_center_id, DROP COLUMN end_logistics_point_id;
      CREATE INDEX routes_start_point ON routes(start_point_id);
      CREATE INDEX routes_end_point ON routes(end_point_id);

      -- Deferred checks allow registry and specialization inserts in one transaction.
      -- Lock the registry row to serialize checks for competing specializations.
      CREATE FUNCTION check_point_specialization() RETURNS trigger LANGUAGE plpgsql
        SET search_path FROM CURRENT AS $$
      DECLARE
        previous_id uuid;
        next_id uuid;
        point_id uuid;
        category text;
        has_dc boolean;
        has_lp boolean;
      BEGIN
        IF TG_OP <> 'INSERT' THEN previous_id := OLD.id; END IF;
        IF TG_OP <> 'DELETE' THEN next_id := NEW.id; END IF;
        FOR point_id IN SELECT DISTINCT value FROM unnest(ARRAY[previous_id, next_id]) AS value WHERE value IS NOT NULL LOOP
          SELECT type INTO category FROM points WHERE id = point_id FOR UPDATE;
          IF NOT FOUND THEN CONTINUE; END IF;
          SELECT EXISTS (SELECT 1 FROM distribution_centers WHERE id = point_id),
            EXISTS (SELECT 1 FROM logistics_points WHERE id = point_id) INTO has_dc, has_lp;
          IF NOT ((category = 'distribution-center' AND has_dc AND NOT has_lp)
            OR (category = 'logistics-point' AND has_lp AND NOT has_dc)) THEN
            RAISE EXCEPTION 'Point must have exactly one specialization matching its type'
              USING ERRCODE = '23514', CONSTRAINT = 'points_specialization';
          END IF;
        END LOOP;
        RETURN NULL;
      END $$;
      -- AFTER runs after all tables in a multi-table TRUNCATE have been cleared.
      CREATE FUNCTION check_truncated_point_specializations() RETURNS trigger LANGUAGE plpgsql
        SET search_path FROM CURRENT AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM points p
          WHERE (p.type = 'distribution-center' AND NOT EXISTS (
            SELECT 1 FROM distribution_centers dc WHERE dc.id = p.id
          )) OR (p.type = 'logistics-point' AND NOT EXISTS (
            SELECT 1 FROM logistics_points lp WHERE lp.id = p.id
          ))
        ) THEN
          RAISE EXCEPTION 'TRUNCATE would leave a Point without its specialization'
            USING ERRCODE = '23514', CONSTRAINT = 'points_specialization';
        END IF;
        RETURN NULL;
      END $$;
      CREATE TRIGGER distribution_centers_truncate_specialization AFTER TRUNCATE ON distribution_centers
        FOR EACH STATEMENT EXECUTE FUNCTION check_truncated_point_specializations();
      CREATE TRIGGER logistics_points_truncate_specialization AFTER TRUNCATE ON logistics_points
        FOR EACH STATEMENT EXECUTE FUNCTION check_truncated_point_specializations();
      CREATE CONSTRAINT TRIGGER points_specialization AFTER INSERT OR UPDATE OR DELETE ON points
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_point_specialization();
      CREATE CONSTRAINT TRIGGER distribution_centers_specialization AFTER INSERT OR UPDATE OR DELETE ON distribution_centers
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_point_specialization();
      CREATE CONSTRAINT TRIGGER logistics_points_specialization AFTER INSERT OR UPDATE OR DELETE ON logistics_points
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_point_specialization();
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      LOCK TABLE points, distribution_centers, logistics_points, routes IN ACCESS EXCLUSIVE MODE;
      ALTER TABLE routes
        ADD COLUMN start_distribution_center_id uuid REFERENCES distribution_centers(id) ON DELETE RESTRICT,
        ADD COLUMN start_logistics_point_id uuid REFERENCES logistics_points(id) ON DELETE RESTRICT,
        ADD COLUMN end_distribution_center_id uuid REFERENCES distribution_centers(id) ON DELETE RESTRICT,
        ADD COLUMN end_logistics_point_id uuid REFERENCES logistics_points(id) ON DELETE RESTRICT;
      UPDATE routes r SET
        start_distribution_center_id = CASE WHEN s.type = 'distribution-center' THEN s.id END,
        start_logistics_point_id = CASE WHEN s.type = 'logistics-point' THEN s.id END,
        end_distribution_center_id = CASE WHEN e.type = 'distribution-center' THEN e.id END,
        end_logistics_point_id = CASE WHEN e.type = 'logistics-point' THEN e.id END
      FROM points s, points e WHERE s.id = r.start_point_id AND e.id = r.end_point_id;
      ALTER TABLE routes DROP COLUMN start_point_id, DROP COLUMN end_point_id,
        ADD CONSTRAINT routes_start_point_xor CHECK ((start_distribution_center_id IS NOT NULL) <> (start_logistics_point_id IS NOT NULL)),
        ADD CONSTRAINT routes_end_point_xor CHECK ((end_distribution_center_id IS NOT NULL) <> (end_logistics_point_id IS NOT NULL));
      CREATE INDEX routes_start_dc ON routes(start_distribution_center_id) WHERE start_distribution_center_id IS NOT NULL;
      CREATE INDEX routes_start_lp ON routes(start_logistics_point_id) WHERE start_logistics_point_id IS NOT NULL;
      CREATE INDEX routes_end_dc ON routes(end_distribution_center_id) WHERE end_distribution_center_id IS NOT NULL;
      CREATE INDEX routes_end_lp ON routes(end_logistics_point_id) WHERE end_logistics_point_id IS NOT NULL;
      -- Also allow reverting a local database that ran the earlier migration body.
      DROP TRIGGER IF EXISTS distribution_centers_truncate_specialization ON distribution_centers;
      DROP TRIGGER IF EXISTS logistics_points_truncate_specialization ON logistics_points;
      DROP FUNCTION IF EXISTS check_truncated_point_specializations();
      DROP TRIGGER points_specialization ON points;
      DROP TRIGGER distribution_centers_specialization ON distribution_centers;
      DROP TRIGGER logistics_points_specialization ON logistics_points;
      DROP FUNCTION check_point_specialization();
      ALTER TABLE distribution_centers DROP CONSTRAINT distribution_centers_point_fk,
        ALTER COLUMN id SET DEFAULT gen_random_uuid();
      ALTER TABLE logistics_points DROP CONSTRAINT logistics_points_point_fk,
        ALTER COLUMN id SET DEFAULT gen_random_uuid();
      DROP TABLE points;
    `);
  }
}
