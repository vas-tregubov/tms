import { lookup } from 'node:dns/promises';

import type { DataSource, DataSourceOptions } from 'typeorm';

export class DevelopmentDatabaseError extends Error {}

const isLoopback = (address: string) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);

export const assertDevelopmentOptions = (
  options: DataSourceOptions,
  environment: NodeJS.ProcessEnv = process.env,
) => {
  if (environment.NODE_ENV && environment.NODE_ENV !== 'development')
    throw new DevelopmentDatabaseError(
      'Development database commands require NODE_ENV to be unset or development.',
    );
  if (
    options.type !== 'postgres' ||
    options.database !== 'tms_dev' ||
    !options.host ||
    !['localhost', '127.0.0.1', '::1'].includes(options.host) ||
    options.schema ||
    options.extra ||
    options.url ||
    options.replication
  )
    throw new DevelopmentDatabaseError(
      'Only local PostgreSQL tms_dev is allowed. Check DB_HOST and DB_NAME; tms_test and remote databases are forbidden.',
    );
};

export const assertLocalResolution = async (host: string) => {
  const addresses = await lookup(host, { all: true });
  if (
    !addresses.length ||
    addresses.some(({ address }) => !isLoopback(address))
  )
    throw new DevelopmentDatabaseError(
      'DB_HOST must resolve exclusively to loopback addresses.',
    );
};

export const verifyDevelopmentConnection = async (
  source: DataSource,
  database: 'tms_dev' | 'postgres',
) => {
  const [identity] = await source.query<
    {
      database: string;
      address: string | null;
      port: number;
    }[]
  >(
    'SELECT current_database() AS database, host(inet_server_addr()) AS address, inet_server_port() AS port',
  );
  if (
    !identity ||
    identity.database !== database ||
    !identity.address ||
    !isLoopback(identity.address) ||
    source.options.type !== 'postgres' ||
    identity.port !== (source.options.port ?? 5432)
  )
    throw new DevelopmentDatabaseError(
      'Connected database/server identity does not match the local development target. No setup or seed writes are allowed.',
    );
};
