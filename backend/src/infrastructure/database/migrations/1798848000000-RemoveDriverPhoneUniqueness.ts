import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveDriverPhoneUniqueness1798848000000 implements MigrationInterface {
  name = 'RemoveDriverPhoneUniqueness1798848000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS drivers_current_phone');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE UNIQUE INDEX drivers_current_phone ON drivers(phone) WHERE archived_at IS NULL',
    );
  }
}
