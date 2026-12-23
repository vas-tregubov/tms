import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1799193600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        first_name varchar NOT NULL,
        last_name varchar NOT NULL,
        middle_name varchar,
        phone varchar NOT NULL,
        email varchar NOT NULL,
        role varchar NOT NULL CONSTRAINT users_role CHECK (role IN ('dispatcher', 'admin'))
      );
      CREATE UNIQUE INDEX users_email_unique ON users (lower(email));
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE users');
  }
}
