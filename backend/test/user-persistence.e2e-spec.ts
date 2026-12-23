import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateUsers1799193600000 } from '../src/infrastructure/database/migrations/1799193600000-CreateUsers';
import { UserEntity } from '../src/modules/users/user.entity';
import {
  type CreateUserInput,
  UsersRepository,
} from '../src/modules/users/users.repository';

describe('User persistence (PostgreSQL)', () => {
  const schema = `user_persistence_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let users: UsersRepository;
  const input = (changes: Partial<CreateUserInput> = {}): CreateUserInput => ({
    firstName: 'Ivan',
    lastName: 'Petrov',
    middleName: 'Ivanovich',
    phone: '+7 900 000 00 00',
    email: 'ivan@example.com',
    role: 'dispatcher',
    ...changes,
  });

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Persistence tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: [CreateUsers1799193600000],
    });
    await source.initialize();
    expect(await source.query('SELECT current_database() AS name')).toEqual([
      { name: 'tms_test' },
    ]);
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    await source.undoLastMigration();
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.users`)).toBe(false);
    } finally {
      await runner.release();
    }
    await source.runMigrations();
    users = new UsersRepository(source);
  });

  afterAll(async () => {
    if (source?.isInitialized) {
      try {
        await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await source.destroy();
      }
    }
  });
  beforeEach(async () => {
    await source.getRepository(UserEntity).clear();
  });

  it('saves and reads all fields and persists across reconnects', async () => {
    const saved = await users.create(input());
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    await source.destroy();
    await source.initialize();
    expect(await users.findById(saved.id)).toEqual({
      ...input(),
      id: saved.id,
    });
    expect(await users.findById(randomUUID())).toBeNull();
  });

  it.each([undefined, null])(
    'allows absent middle name: %s',
    async (middleName) => {
      const saved = await users.create(input({ middleName }));
      expect(await users.findById(saved.id)).toMatchObject({
        middleName: null,
      });
    },
  );

  it.each(['firstName', 'lastName', 'phone', 'email'] as const)(
    'rejects missing, null, blank and non-string %s in application writes',
    async (field) => {
      for (const value of [undefined, null, '', ' \t\n ', 42]) {
        await expect(
          users.create({ ...input(), [field]: value }),
        ).rejects.toThrow(TypeError);
      }
      expect(await source.getRepository(UserEntity).count()).toBe(0);
    },
  );

  it.each(['dispatcher', 'admin'] as const)(
    'persists role %s',
    async (role) => {
      const saved = await users.create(input({ role }));
      expect(await users.findById(saved.id)).toMatchObject({ role });
    },
  );

  it.each(['owner', '', undefined, null])(
    'rejects invalid or absent role %s',
    async (role) => {
      const invalid = { ...input(), role } as unknown as CreateUserInput;
      await expect(users.create(invalid)).rejects.toThrow(TypeError);
      await expect(
        source.getRepository(UserEntity).insert(invalid),
      ).rejects.toMatchObject({
        driverError: { code: role == null ? '23502' : '23514' },
      });
      expect(await source.getRepository(UserEntity).count()).toBe(0);
    },
  );

  it('normalizes email and rejects duplicates including concurrent case variants', async () => {
    const saved = await users.create(input({ email: '  IVAN@Example.COM \t' }));
    expect((await users.findById(saved.id))?.email).toBe('ivan@example.com');
    await expect(users.create(input())).rejects.toMatchObject({
      driverError: { code: '23505' },
    });
    const results = await Promise.allSettled([
      users.create(input({ email: 'OTHER@example.com' })),
      users.create(input({ email: ' other@EXAMPLE.COM ' })),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    await expect(
      source
        .getRepository(UserEntity)
        .insert(input({ email: 'IVAN@EXAMPLE.COM' })),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
  });

  it('allows shared names and phones and preserves supplied strings', async () => {
    const first = await users.create(input({ firstName: ' Ivan ' }));
    const second = await users.create(input({ email: 'second@example.com' }));
    expect(first.phone).toBe(second.phone);
    expect((await users.findById(first.id))?.firstName).toBe(' Ivan ');
  });

  it('enforces database NOT NULL independently of application validation', async () => {
    for (const field of ['firstName', 'lastName', 'phone', 'email'] as const) {
      await expect(
        source.getRepository(UserEntity).insert({ ...input(), [field]: null }),
      ).rejects.toMatchObject({ driverError: { code: '23502' } });
    }
  });

  it('matches entity column types, names, nullability and defaults to the migrated schema', async () => {
    const runner = source.createQueryRunner();
    try {
      const table = await runner.getTable(`${schema}.users`);
      const metadata = source.getMetadata(UserEntity);
      expect(table?.columns).toHaveLength(7);
      for (const column of metadata.columns) {
        const actual = table?.findColumnByName(column.databaseName);
        expect(actual).toMatchObject({
          type: column.type === 'varchar' ? 'character varying' : column.type,
          isNullable: column.isNullable,
          isPrimary: column.isPrimary,
        });
      }
      expect(table?.findColumnByName('role')?.default).toBeUndefined();
      expect(
        table?.checks.find((check) => check.name === 'users_role'),
      ).toBeDefined();
      expect(
        metadata.checks.find((check) => check.name === 'users_role'),
      ).toBeDefined();
      const defaults = await source.query<{ column_default: string }[]>(
        `SELECT column_default FROM information_schema.columns
         WHERE table_schema = $1 AND table_name = 'users' AND column_name = 'id'`,
        [schema],
      );
      expect(defaults[0].column_default).toContain('gen_random_uuid()');
      expect(await source.showMigrations()).toBe(false);
    } finally {
      await runner.release();
    }
  });
});
