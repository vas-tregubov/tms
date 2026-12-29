import { DataSource, type DataSourceOptions, type QueryRunner } from 'typeorm';

import {
  assertDevelopmentOptions,
  assertLocalResolution,
  verifyDevelopmentConnection,
} from './guard';

export const setupDevelopmentDatabase = async (options: DataSourceOptions) => {
  assertDevelopmentOptions(options);
  if (options.type !== 'postgres' || !options.host) return;
  await assertLocalResolution(options.host);
  const maintenance = new DataSource({
    ...options,
    database: 'postgres',
    entities: [],
    migrations: [],
  });
  let target: DataSource | undefined;
  let locked = false;
  let migrationLock: QueryRunner | undefined;
  let migrationsLocked = false;
  const cleanupErrors: unknown[] = [];
  const runner = maintenance.createQueryRunner();
  try {
    await maintenance.initialize();
    await verifyDevelopmentConnection(maintenance, 'postgres');
    await runner.connect();
    await runner.query('SELECT pg_advisory_lock(258, 0)');
    locked = true;
    const exists = await runner.manager.query<{ exists: boolean }[]>(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      ['tms_dev'],
    );
    if (!exists[0].exists) {
      try {
        await runner.query('CREATE DATABASE "tms_dev"');
      } catch (error) {
        // Another local tool may have created it between the check and CREATE.
        if ((error as { code?: string }).code !== '42P04') throw error;
      }
    }
    target = new DataSource(options);
    await target.initialize();
    await verifyDevelopmentConnection(target, 'tms_dev');
    migrationLock = target.createQueryRunner();
    await migrationLock.connect();
    await migrationLock.query('SELECT pg_advisory_lock(258, 1)');
    migrationsLocked = true;
    await target.runMigrations();
  } finally {
    // Attempt every cleanup in order; preserve the operation's original error.
    for (const cleanup of [
      async () => {
        if (migrationsLocked && migrationLock)
          await migrationLock.query('SELECT pg_advisory_unlock(258, 1)');
      },
      async () => {
        if (migrationLock && !migrationLock.isReleased)
          await migrationLock.release();
      },
      async () => {
        if (target?.isInitialized) await target.destroy();
      },
      async () => {
        if (locked) await runner.query('SELECT pg_advisory_unlock(258, 0)');
      },
      async () => {
        if (!runner.isReleased) await runner.release();
      },
      async () => {
        if (maintenance.isInitialized) await maintenance.destroy();
      },
    ]) {
      try {
        await cleanup();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
  }
  if (cleanupErrors.length) throw cleanupErrors[0];
};
