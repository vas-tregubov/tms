import { extname, resolve } from 'node:path';

import { DataSource } from 'typeorm';

import {
  readDatabaseEnvironment,
  readDatabaseOptions,
} from '../database.config';
import {
  assertDevelopmentOptions,
  assertLocalResolution,
  DevelopmentDatabaseError,
  verifyDevelopmentConnection,
} from './guard';
import { DemoSeedConflict, seedDemoData } from './seed';
import { setupDevelopmentDatabase } from './setup';

const run = async () => {
  const command = process.argv[2];
  if (process.argv.length !== 3 || (command !== 'setup' && command !== 'seed'))
    throw new DevelopmentDatabaseError('Expected setup or seed.');
  const environment = readDatabaseEnvironment();
  const configured = readDatabaseOptions(environment);
  assertDevelopmentOptions(configured, environment);
  // npm commands run TypeScript directly, including on checkouts without dist.
  const options = {
    ...configured,
    migrations: [
      resolve(__dirname, '..', 'migrations', `*${extname(__filename)}`),
    ],
  };
  if (command === 'setup') {
    await setupDevelopmentDatabase(options);
    console.log('Local tms_dev is available and migrations are applied.');
    return;
  }
  if (options.type !== 'postgres' || !options.host) return;
  await assertLocalResolution(options.host);
  const source = new DataSource(options);
  let failed = false;
  try {
    await source.initialize();
    await verifyDevelopmentConnection(source, 'tms_dev');
    await seedDemoData(source);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    if (source.isInitialized)
      await source.destroy().catch((error: unknown) => {
        if (!failed) throw error;
      });
  }
  console.log(
    'Development demo data is ready. Existing records were preserved.',
  );
};

void run().catch((error: unknown) => {
  if (
    error instanceof Error &&
    error.message.startsWith('Duplicate migrations:')
  ) {
    console.error(
      'Duplicate migration files detected. Resolve duplicate source migration files before running development database commands.',
    );
    process.exitCode = 1;
    return;
  }
  console.error(
    error instanceof DevelopmentDatabaseError ||
      error instanceof DemoSeedConflict
      ? error.message
      : process.argv[2] === 'setup'
        ? 'Database setup did not finish successfully. Check local PostgreSQL, DB_* settings and database creation/migration permissions. The database may have been created; rerun db:setup after resolving the problem.'
        : 'Demo seed did not finish successfully. Check local PostgreSQL, DB_* settings, migrations and conflicts with existing demo records. Failed seed transactions are rolled back; existing records are preserved.',
  );
  process.exitCode = 1;
});
