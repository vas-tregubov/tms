import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

import { DataSource } from 'typeorm';

import { assertDevelopmentOptions, verifyDevelopmentConnection } from './guard';

const safe = {
  type: 'postgres',
  host: '127.0.0.1',
  port: 5432,
  database: 'tms_dev',
} as const;

describe('Development database safety', () => {
  it('accepts only explicit local development targets', () => {
    for (const host of ['localhost', '127.0.0.1', '::1'])
      expect(() =>
        assertDevelopmentOptions({ ...safe, host }, {}),
      ).not.toThrow();
  });
  it.each([
    { ...safe, database: 'tms_test' },
    { ...safe, database: 'production' },
    { ...safe, host: 'db.example.com' },
    { ...safe, host: '/tmp' },
    { ...safe, host: 'localhost.example.com' },
    { ...safe, url: 'postgres://localhost/tms_dev' },
    { ...safe, extra: { options: '-c search_path=other' } },
    { ...safe, schema: 'other' },
  ])('rejects unsafe options before connecting', (options) => {
    expect(() => assertDevelopmentOptions(options, {})).toThrow();
  });
  it.each(['production', 'test', 'staging'])(
    'rejects NODE_ENV=%s',
    (NODE_ENV) => {
      expect(() => assertDevelopmentOptions(safe, { NODE_ENV })).toThrow();
    },
  );
  it.each([
    { database: 'tms_dev', address: '10.0.0.1', port: 5432 },
    { database: 'tms_test', address: '127.0.0.1', port: 5432 },
    { database: 'tms_dev', address: null, port: 5432 },
    { database: 'tms_dev', address: '127.0.0.1', port: 5433 },
  ])('rejects an unexpected connected server identity', async (identity) => {
    const source = new DataSource(safe);
    jest.spyOn(source, 'query').mockResolvedValue([identity]);
    await expect(
      verifyDevelopmentConnection(source, 'tms_dev'),
    ).rejects.toThrow();
  });
  it('accepts the verified maintenance and target connections', async () => {
    const source = new DataSource(safe);
    const query = jest.spyOn(source, 'query');
    for (const database of ['postgres', 'tms_dev'] as const) {
      query.mockResolvedValueOnce([{ database, address: '::1', port: 5432 }]);
      await expect(
        verifyDevelopmentConnection(source, database),
      ).resolves.toBeUndefined();
    }
  });
});

describe('Direct TypeScript development commands', () => {
  it.each(['setup', 'seed'])(
    'runs the source %s CLI and refuses tms_test before connecting',
    (command) => {
      const backend = resolve(__dirname, '../../../..');
      const result = spawnSync(
        resolve(backend, 'node_modules/.bin/ts-node'),
        [resolve(__dirname, 'cli.ts'), command],
        {
          cwd: backend,
          env: {
            ...process.env,
            NODE_ENV: 'development',
            DB_HOST: '127.0.0.1',
            DB_PORT: '5432',
            DB_USER: 'seed_guard_test',
            DB_NAME: 'tms_test',
          },
          encoding: 'utf8',
          timeout: 30000,
        },
      );
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain(
        'Only local PostgreSQL tms_dev is allowed',
      );
      expect(result.stderr).not.toContain('TSError');
    },
  );
});
