import { existsSync, readFileSync } from 'node:fs';

import { createDatabaseOptions, readDatabaseOptions } from './database.config';

jest.mock('node:fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
}));

const environment: NodeJS.ProcessEnv = {
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USER: 'test_user',
  DB_NAME: 'tms_test',
};

describe('database configuration', () => {
  afterEach(() => jest.resetAllMocks());
  it('uses explicit environment settings without automatic schema changes', () => {
    expect(readDatabaseOptions(environment)).toMatchObject({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      username: 'test_user',
      database: 'tms_test',
      synchronize: false,
      migrationsRun: false,
      logging: false,
    });
  });

  it.each(['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_NAME'])(
    'rejects missing %s without disclosing environment values',
    (name) => {
      expect(() => readDatabaseOptions({ ...environment, [name]: '' })).toThrow(
        `Missing required environment variable: ${name}`,
      );
    },
  );

  it.each(['0', '65536', '1.5', '5432invalid'])(
    'rejects invalid ports (%s)',
    (port) => {
      expect(() =>
        readDatabaseOptions({ ...environment, DB_PORT: port }),
      ).toThrow('DB_PORT must be an integer between 1 and 65535');
    },
  );
  it('merges the local env file with process overrides without changing process.env', () => {
    jest.mocked(existsSync).mockReturnValue(true);
    jest
      .mocked(readFileSync)
      .mockReturnValue(
        'DB_HOST=localhost\nDB_PORT=5432\nDB_USER=test_user\nDB_NAME=tms_dev\n',
      );
    const before = process.env.DB_NAME;
    expect(createDatabaseOptions({ DB_NAME: 'tms_dev' })).toMatchObject({
      database: 'tms_dev',
      host: 'localhost',
      port: 5432,
      username: 'test_user',
    });
    expect(process.env.DB_NAME).toBe(before);
  });

  it('does not access local credentials for explicit test configuration', () => {
    expect(createDatabaseOptions(environment)).toMatchObject({
      database: 'tms_test',
    });
    expect(existsSync).not.toHaveBeenCalled();
    expect(readFileSync).not.toHaveBeenCalled();
  });

  it.each(['DB_HOST', 'DB_PORT', 'DB_USER'])(
    'rejects incomplete test configuration without reading local credentials (%s)',
    (name) => {
      expect(() =>
        createDatabaseOptions({ ...environment, [name]: '' }),
      ).toThrow();
      expect(existsSync).not.toHaveBeenCalled();
      expect(readFileSync).not.toHaveBeenCalled();
    },
  );

  it('uses supplied settings when the local env file is absent', () => {
    jest.mocked(existsSync).mockReturnValue(false);
    expect(createDatabaseOptions(environment)).toMatchObject({
      database: 'tms_test',
    });
    expect(readFileSync).not.toHaveBeenCalled();
  });
});
