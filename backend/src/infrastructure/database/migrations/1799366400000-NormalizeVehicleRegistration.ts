import type { MigrationInterface, QueryRunner } from 'typeorm';

// Match JavaScript String.trim(), including nonbreaking spaces and BOM.
const trimmedRegistration = String.raw`btrim(registration_number, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')`;

export class NormalizeVehicleRegistration1799366400000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      LOCK TABLE vehicles IN ACCESS EXCLUSIVE MODE;
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM vehicles WHERE ${trimmedRegistration} = '') THEN
          RAISE EXCEPTION 'Vehicle registration normalization requires nonblank numbers; no records were changed';
        END IF;
        IF EXISTS (SELECT 1 FROM vehicles WHERE archived_at IS NULL GROUP BY lower(${trimmedRegistration}) HAVING count(*) > 1) THEN
          RAISE EXCEPTION 'Vehicle registration normalization found duplicate active numbers; no records were changed';
        END IF;
      END $$;
      UPDATE vehicles SET registration_number = ${trimmedRegistration}
        WHERE registration_number <> ${trimmedRegistration};
      ALTER TABLE vehicles ADD CONSTRAINT vehicles_registration_trimmed
        CHECK (registration_number = ${trimmedRegistration} AND registration_number <> '');
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    // Removed whitespace cannot be restored.
    await runner.query(
      'ALTER TABLE vehicles DROP CONSTRAINT vehicles_registration_trimmed',
    );
  }
}
