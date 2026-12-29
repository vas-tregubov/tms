import { DataSource } from 'typeorm';

import { setupDevelopmentDatabase } from './setup';

const options = {
  type: 'postgres',
  host: '127.0.0.1',
  port: 5432,
  database: 'tms_dev',
} as const;

describe('Development database setup (no database connections)', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  let exists: boolean;
  let remote: boolean;
  let queryFailure: string | undefined;
  let releaseFailure: boolean;
  let migrationsMock: jest.SpiedFunction<DataSource['runMigrations']>;
  let destroyMock: jest.SpiedFunction<DataSource['destroy']>;
  const statements: string[] = [];
  beforeEach(() => {
    process.env.NODE_ENV = 'development';
    exists = false;
    remote = false;
    queryFailure = undefined;
    releaseFailure = false;
    statements.length = 0;
    jest.spyOn(DataSource.prototype, 'initialize').mockImplementation(function (
      this: DataSource,
    ) {
      Object.defineProperty(this, 'isInitialized', {
        value: true,
        configurable: true,
      });
      return Promise.resolve(this);
    });
    destroyMock = jest
      .spyOn(DataSource.prototype, 'destroy')
      .mockImplementation(function (this: DataSource) {
        Object.defineProperty(this, 'isInitialized', {
          value: false,
          configurable: true,
        });
        return Promise.resolve();
      });
    jest.spyOn(DataSource.prototype, 'query').mockImplementation(function (
      this: DataSource,
    ) {
      return Promise.resolve([
        {
          database: this.options.database,
          address: remote ? '10.0.0.2' : '127.0.0.1',
          port: 5432,
        },
      ]);
    });
    jest
      .spyOn(DataSource.prototype, 'createQueryRunner')
      .mockImplementation(() => {
        const query = jest.fn((sql: string) => {
          statements.push(sql);
          if (sql === queryFailure)
            return Promise.reject(new Error('lock failed'));
          if (sql.startsWith('SELECT EXISTS'))
            return Promise.resolve([{ exists }]);
          if (sql.startsWith('CREATE DATABASE')) exists = true;
          return Promise.resolve([]);
        });
        return {
          connect: jest.fn().mockResolvedValue(undefined),
          query,
          manager: { query },
          isReleased: false,
          release: jest.fn(() =>
            releaseFailure
              ? Promise.reject(new Error('release failed'))
              : Promise.resolve(),
          ),
        } as unknown as ReturnType<DataSource['createQueryRunner']>;
      });
    migrationsMock = jest
      .spyOn(DataSource.prototype, 'runMigrations')
      .mockResolvedValue([]);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });
  it('creates only missing tms_dev, applies migrations and closes both connections', async () => {
    await setupDevelopmentDatabase(options);
    expect(
      statements.filter((sql) => sql.startsWith('CREATE DATABASE')),
    ).toEqual(['CREATE DATABASE "tms_dev"']);
    expect(migrationsMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledTimes(2);
  });
  it('does not create an existing database', async () => {
    exists = true;
    await setupDevelopmentDatabase(options);
    expect(statements.some((sql) => sql.startsWith('CREATE DATABASE'))).toBe(
      false,
    );
  });
  it('refuses a nonlocal actual server before CREATE or migration writes', async () => {
    remote = true;
    await expect(setupDevelopmentDatabase(options)).rejects.toThrow('identity');
    expect(statements).toEqual([]);
    expect(migrationsMock).not.toHaveBeenCalled();
    expect(destroyMock).toHaveBeenCalledTimes(1);
  });
  it('releases resources and locks after a migration failure', async () => {
    migrationsMock.mockRejectedValueOnce(new Error('migration failed'));
    await expect(setupDevelopmentDatabase(options)).rejects.toThrow(
      'migration failed',
    );
    expect(
      statements.filter((sql) => sql.includes('pg_advisory_unlock')),
    ).toHaveLength(2);
    expect(destroyMock).toHaveBeenCalledTimes(2);
  });
  it('does not unlock a migration lock that was not acquired', async () => {
    queryFailure = 'SELECT pg_advisory_lock(258, 1)';
    await expect(setupDevelopmentDatabase(options)).rejects.toThrow(
      'lock failed',
    );
    expect(
      statements.filter((sql) => sql.includes('pg_advisory_unlock')),
    ).toEqual(['SELECT pg_advisory_unlock(258, 0)']);
    expect(migrationsMock).not.toHaveBeenCalled();
    expect(destroyMock).toHaveBeenCalledTimes(2);
  });
  it('preserves the migration error and continues cleanup when release fails', async () => {
    migrationsMock.mockRejectedValueOnce(new Error('migration failed'));
    releaseFailure = true;
    await expect(setupDevelopmentDatabase(options)).rejects.toThrow(
      'migration failed',
    );
    expect(
      statements.filter((sql) => sql.includes('pg_advisory_unlock')),
    ).toHaveLength(2);
    expect(destroyMock).toHaveBeenCalledTimes(2);
  });
  it('reports cleanup failure after successful migrations and closes both pools', async () => {
    releaseFailure = true;
    await expect(setupDevelopmentDatabase(options)).rejects.toThrow(
      'release failed',
    );
    expect(migrationsMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledTimes(2);
  });
});
