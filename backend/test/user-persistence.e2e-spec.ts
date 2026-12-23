import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateUsers1799193600000 } from '../src/infrastructure/database/migrations/1799193600000-CreateUsers';
import { UserEntity } from '../src/modules/users/user.entity';
import {
  type CreateUserInput,
  UsersRepository,
} from '../src/modules/users/users.repository';

// Ownership is granted only after verifying the connection and creating this schema.
const schemaLifecycle = (source: DataSource, schema: string) => {
  let owned = false;
  return {
    async create() {
      const identity = await source.query<{ name: string }[]>(
        'SELECT current_database() AS name',
      );
      if (identity[0]?.name !== 'tms_test')
        throw new Error(
          'Persistence tests require a verified tms_test connection',
        );
      await source.query(`CREATE SCHEMA "${schema}"`);
      owned = true;
    },
    async cleanup() {
      if (!source.isInitialized) return;
      try {
        if (owned) await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await source.destroy();
      }
    },
  };
};

// Mock the connection: these failure paths never connect to any database.
describe('User test schema cleanup guard', () => {
  it.each([
    'wrong database',
    'identity query failure',
    'schema creation failure',
  ])(
    'releases the connection without dropping a schema after %s',
    async (failure) => {
      const source = new DataSource({ type: 'postgres' });
      Object.defineProperty(source, 'isInitialized', { value: true });
      const query = jest.spyOn(source, 'query');
      if (failure === 'identity query failure')
        query.mockRejectedValueOnce(new Error('identity failed'));
      else
        query.mockResolvedValueOnce([
          {
            name:
              failure === 'wrong database' ? 'unexpected_database' : 'tms_test',
          },
        ]);
      if (failure === 'schema creation failure')
        query.mockRejectedValueOnce(new Error('creation failed'));
      const destroy = jest.spyOn(source, 'destroy').mockResolvedValue();
      const lifecycle = schemaLifecycle(source, 'user_test_guard');
      try {
        await expect(lifecycle.create()).rejects.toThrow();
      } finally {
        await lifecycle.cleanup();
      }
      expect(
        query.mock.calls.some(([sql]) => sql.includes('DROP SCHEMA')),
      ).toBe(false);
      expect(destroy).toHaveBeenCalledTimes(1);
    },
  );
});

describe('User persistence (PostgreSQL)', () => {
  const schema = `user_persistence_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let users: UsersRepository;
  let lifecycle: ReturnType<typeof schemaLifecycle> | undefined;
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
    lifecycle = schemaLifecycle(source, schema);
    await source.initialize();
    await lifecycle.create();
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
    await lifecycle?.cleanup();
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

  it.each([
    'иван@example.com',
    'ivan@пример.com',
    'İvan@example.com',
    'Kate@example.com',
    'plain-address',
    'a..b@example.com',
    '.a@example.com',
    'a@-example.com',
    'a b@example.com',
    'a\u0000b@example.com',
  ])(
    'rejects unsupported or malformed email %s before persistence',
    async (email) => {
      const getRepository = jest.spyOn(source, 'getRepository');
      try {
        await expect(users.create(input({ email }))).rejects.toThrow(TypeError);
        expect(getRepository).not.toHaveBeenCalled();
      } finally {
        getRepository.mockRestore();
      }
    },
  );

  it.each([
    'Test.User-123_tag+dispatch@example-domain.com',
    "o'connor@example.com",
    '123@example.org',
  ])(
    'persists valid ASCII email %s and rejects its case variant',
    async (email) => {
      const saved = await users.create(input({ email: `  ${email}  ` }));
      expect((await users.findById(saved.id))?.email).toBe(email.toLowerCase());
      await expect(
        users.create(input({ email: email.toUpperCase() })),
      ).rejects.toMatchObject({
        driverError: { code: '23505' },
      });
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
