import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRoutePersistence1795824000000 implements MigrationInterface {
  name = 'CreateRoutePersistence1795824000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE distribution_centers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL CONSTRAINT distribution_centers_name_nonblank CHECK (btrim(name) <> ''),
        address text NOT NULL CONSTRAINT distribution_centers_address_nonblank CHECK (btrim(address) <> ''),
        latitude double precision,
        longitude double precision,
        archived_at timestamptz,
        CONSTRAINT distribution_centers_coordinates CHECK (
          (latitude IS NULL AND longitude IS NULL) OR
          (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
        )
      );
      CREATE TABLE logistics_points (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL CONSTRAINT logistics_points_name_nonblank CHECK (btrim(name) <> ''),
        address text NOT NULL CONSTRAINT logistics_points_address_nonblank CHECK (btrim(address) <> ''),
        latitude double precision,
        longitude double precision,
        schedule text NOT NULL,
        status text NOT NULL,
        archived_at timestamptz,
        CONSTRAINT logistics_points_coordinates CHECK (
          (latitude IS NULL AND longitude IS NULL) OR
          (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
        )
      );
      CREATE SEQUENCE route_number_seq AS bigint NO CYCLE;
      CREATE FUNCTION next_route_number() RETURNS text LANGUAGE sql VOLATILE AS $$
        SELECT 'MR-' || lpad(n::text, greatest(6, length(n::text)), '0')
        FROM nextval('route_number_seq') AS n
      $$;
      CREATE TABLE routes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number text NOT NULL UNIQUE DEFAULT next_route_number(),
        date date NOT NULL,
        start_distribution_center_id uuid REFERENCES distribution_centers(id) ON DELETE RESTRICT,
        start_logistics_point_id uuid REFERENCES logistics_points(id) ON DELETE RESTRICT,
        end_distribution_center_id uuid REFERENCES distribution_centers(id) ON DELETE RESTRICT,
        end_logistics_point_id uuid REFERENCES logistics_points(id) ON DELETE RESTRICT,
        start_time time(0) without time zone NOT NULL,
        end_time time(0) without time zone NOT NULL,
        status text NOT NULL DEFAULT 'created',
        comment text,
        CONSTRAINT routes_start_point_xor CHECK ((start_distribution_center_id IS NOT NULL) <> (start_logistics_point_id IS NOT NULL)),
        CONSTRAINT routes_end_point_xor CHECK ((end_distribution_center_id IS NOT NULL) <> (end_logistics_point_id IS NOT NULL)),
        CONSTRAINT routes_status CHECK (status IN ('created', 'assigned', 'intransit', 'completed')),
        CONSTRAINT routes_start_time_minute CHECK (start_time < TIME '24:00' AND EXTRACT(SECOND FROM start_time) = 0),
        CONSTRAINT routes_end_time_minute CHECK (end_time < TIME '24:00' AND EXTRACT(SECOND FROM end_time) = 0)
      );
      CREATE INDEX routes_start_dc ON routes(start_distribution_center_id) WHERE start_distribution_center_id IS NOT NULL;
      CREATE INDEX routes_start_lp ON routes(start_logistics_point_id) WHERE start_logistics_point_id IS NOT NULL;
      CREATE INDEX routes_end_dc ON routes(end_distribution_center_id) WHERE end_distribution_center_id IS NOT NULL;
      CREATE INDEX routes_end_lp ON routes(end_logistics_point_id) WHERE end_logistics_point_id IS NOT NULL;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE routes;
      DROP FUNCTION next_route_number();
      DROP SEQUENCE route_number_seq;
      DROP TABLE logistics_points;
      DROP TABLE distribution_centers;
    `);
  }
}
