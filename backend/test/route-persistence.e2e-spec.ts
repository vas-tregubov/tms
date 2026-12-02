import { randomUUID } from 'node:crypto';

import { DataSource } from 'typeorm';

import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { DistributionCenterEntity } from '../src/modules/distribution-centers/distribution-center.entity';
import { LogisticsPointEntity } from '../src/modules/logistics-points/logistics-point.entity';
import { RouteEntity } from '../src/modules/routes/route.entity';
import {
  type CreateRouteInput,
  RoutesRepository,
} from '../src/modules/routes/routes.repository';

// Run under the existing E2E configuration and its tms_test-only environment guard.
// Each suite owns a separate schema; no application tables or existing test data are erased.
describe('Route persistence (PostgreSQL)', () => {
  const schema = `route_persistence_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let routes: RoutesRepository;
  let center: DistributionCenterEntity;
  let point: LogisticsPointEntity;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Persistence tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      extra: {
        options: `-c search_path=${schema},public`,
        application_name: schema,
      },
      migrations: [CreateRoutePersistence1795824000000],
    });
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    expect(await source.showMigrations()).toBe(false);
    await source.undoLastMigration();
    const runner = source.createQueryRunner();
    try {
      expect(await runner.hasTable(`${schema}.routes`)).toBe(false);
    } finally {
      await runner.release();
    }
    await source.runMigrations();
    routes = new RoutesRepository(source);
  }, 30_000);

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
    await source.query(
      `TRUNCATE "${schema}".routes, "${schema}".distribution_centers, "${schema}".logistics_points`,
    );
    // The same UUID may belong to both independent directories.
    const id = randomUUID();
    center = await source
      .getRepository(DistributionCenterEntity)
      .save({ id, name: 'Alpha Depot', address: 'Depot address' });
    point = await source.getRepository(LogisticsPointEntity).save({
      id,
      name: 'Beta Point',
      address: 'Point address',
      schedule: 'Daily',
      status: 'active',
    });
  });

  const input = (
    overrides: Partial<CreateRouteInput> = {},
  ): CreateRouteInput => ({
    date: '2026-11-02',
    startPoint: { type: 'distribution-center', id: center.id },
    endPoint: { type: 'logistics-point', id: point.id },
    startTime: '09:00',
    endTime: '10:30',
    comment: 'Original note',
    ...overrides,
  });

  it.each([
    ['distribution-center', 'distribution-center'],
    ['distribution-center', 'logistics-point'],
    ['logistics-point', 'distribution-center'],
    ['logistics-point', 'logistics-point'],
  ] as const)(
    'creates and reads %s → %s with UUID, number and correct relations',
    async (startType, endType) => {
      const saved = await routes.create(
        input({
          startPoint: { type: startType, id: center.id },
          endPoint: { type: endType, id: point.id },
        }),
      );
      expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(saved.number).toMatch(/^MR-\d{6,}$/);
      const read = await routes.findById(saved.id);
      expect(read).toMatchObject({
        id: saved.id,
        number: saved.number,
        status: 'created',
        date: '2026-11-02',
        startTime: '09:00:00',
        endTime: '10:30:00',
        comment: 'Original note',
      });
      expect(
        read?.startDistributionCenter?.name ?? read?.startLogisticsPoint?.name,
      ).toBe(
        startType === 'distribution-center' ? 'Alpha Depot' : 'Beta Point',
      );
      expect(
        read?.endDistributionCenter?.name ?? read?.endLogisticsPoint?.name,
      ).toBe(endType === 'distribution-center' ? 'Alpha Depot' : 'Beta Point');
    },
  );

  it('partially updates fields, replaces the whole endpoint, and clears only explicit null comments', async () => {
    const saved = await routes.create(input());
    const updated = await routes.update(saved.id, {
      date: '2026-11-03',
      startPoint: { type: 'logistics-point', id: point.id },
      endPoint: { type: 'distribution-center', id: center.id },
      startTime: '08:15',
      endTime: '11:45',
    });
    expect(updated).toMatchObject({
      id: saved.id,
      number: saved.number,
      status: 'created',
      date: '2026-11-03',
      startDistributionCenterId: null,
      startLogisticsPointId: point.id,
      endDistributionCenterId: center.id,
      endLogisticsPointId: null,
      comment: 'Original note',
      startTime: '08:15:00',
      endTime: '11:45:00',
    });
    expect(await routes.findById(saved.id)).toEqual(updated);
    expect(await routes.update(saved.id, { comment: null })).toMatchObject({
      comment: null,
    });
  });

  it('does not accept server-owned fields through runtime inputs', async () => {
    const saved = await routes.create({
      ...input(),
      id: randomUUID(),
      number: 'forged',
      status: 'completed',
    } as CreateRouteInput);
    expect(saved.status).toBe('created');
    expect(saved.number).not.toBe('forged');
    const updated = await routes.update(saved.id, {
      comment: 'Allowed',
      id: randomUUID(),
      number: 'forged',
      status: 'completed',
    } as Partial<CreateRouteInput>);
    expect(updated).toMatchObject({
      id: saved.id,
      number: saved.number,
      status: 'created',
    });
  });

  it('preserves both partial updates under actual row-lock contention', async () => {
    const saved = await routes.create(input());
    const blocker = source.createQueryRunner();
    await blocker.startTransaction();
    try {
      await blocker.query('SELECT id FROM routes WHERE id = $1 FOR UPDATE', [
        saved.id,
      ]);
      const updates = Promise.allSettled([
        routes.update(saved.id, { comment: 'New note' }),
        routes.update(saved.id, { date: '2026-11-04' }),
      ]);
      try {
        const deadline = Date.now() + 5000;
        let waiting = 0;
        while (waiting < 2 && Date.now() < deadline) {
          const activity = await source.query<{ waiting: number }[]>(
            `SELECT count(*)::int AS waiting FROM pg_stat_activity
             WHERE application_name = $1 AND wait_event_type = 'Lock'`,
            [schema],
          );
          waiting = activity[0].waiting;
          if (waiting < 2)
            await new Promise<void>((resolve) => setTimeout(resolve, 10));
        }
        // Both updates must overlap, rather than merely happen to run sequentially.
        expect(waiting).toBe(2);
      } finally {
        await blocker.rollbackTransaction();
        const results = await updates;
        expect(results.map((result) => result.status)).toEqual([
          'fulfilled',
          'fulfilled',
        ]);
      }
    } finally {
      if (blocker.isTransactionActive) await blocker.rollbackTransaction();
      await blocker.release();
    }
    expect(await routes.findById(saved.id)).toMatchObject({
      comment: 'New note',
      date: '2026-11-04',
      number: saved.number,
    });
  }, 10_000);

  it('retains a committed Route after closing and reopening the PostgreSQL connection', async () => {
    const saved = await routes.create(input());
    await source.destroy();
    await source.initialize();
    routes = new RoutesRepository(source);
    expect(await routes.findById(saved.id)).toMatchObject({
      id: saved.id,
      number: saved.number,
      date: saved.date,
      status: 'created',
      comment: 'Original note',
      startDistributionCenterId: center.id,
      endLogisticsPointId: point.id,
    });
  });

  it('does not invent an ordering rule for overnight acceptance windows', async () => {
    expect(
      await routes.create(input({ startTime: '23:30', endTime: '01:00' })),
    ).toMatchObject({
      startTime: '23:30:00',
      endTime: '01:00:00',
    });
  });

  it('returns null for a missing UUID on read and update', async () => {
    expect(await routes.findById(randomUUID())).toBeNull();
    expect(await routes.update(randomUUID(), { comment: null })).toBeNull();
  });

  it.each(['completed', 'assigned', 'intransit'] as const)(
    'does not update a %s Route without approved edit semantics',
    async (status) => {
      const saved = await routes.create(input());
      await source.getRepository(RouteEntity).update(saved.id, { status });
      await expect(
        routes.update(saved.id, { comment: 'Changed' }),
      ).rejects.toThrow();
      expect(await routes.findById(saved.id)).toMatchObject({
        status,
        comment: 'Original note',
      });
    },
  );

  it('rolls back the entire update when a referenced point does not exist', async () => {
    const saved = await routes.create(input());
    await expect(
      routes.update(saved.id, {
        comment: 'Must not persist',
        endPoint: { type: 'logistics-point', id: randomUUID() },
      }),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
    expect(await routes.findById(saved.id)).toMatchObject({
      comment: 'Original note',
      endLogisticsPointId: point.id,
    });
  });

  it('rejects invalid creates without inserting partial data', async () => {
    await expect(
      routes.create(
        input({ endPoint: { type: 'logistics-point', id: randomUUID() } }),
      ),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
    expect((await routes.findAll()).total).toBe(0);
  });

  it('allocates unique numbers across concurrent creates and beyond six digits', async () => {
    await source.query("SELECT setval('route_number_seq', 999998)");
    const saved = await Promise.all(
      Array.from({ length: 8 }, () => routes.create(input())),
    );
    expect(new Set(saved.map((route) => route.id)).size).toBe(8);
    expect(new Set(saved.map((route) => route.number)).size).toBe(8);
    expect(saved.some((route) => route.number === 'MR-1000000')).toBe(true);
  });

  it('filters inclusively, searches numbers and point names, sorts and paginates', async () => {
    const first = await routes.create(input({ date: '2026-11-01' }));
    const second = await routes.create(input({ date: '2026-11-02' }));
    const third = await routes.create(input({ date: '2026-11-03' }));
    const fourth = await routes.create(input({ date: '2026-11-02' }));
    await source
      .getRepository(RouteEntity)
      .update([first.id, second.id, third.id], { status: 'assigned' });
    const all = await routes.findAll({ search: '  bEtA  ', limit: 1 });
    const expected = [first, second, third, fourth].sort((a, b) =>
      b.number.localeCompare(a.number),
    );
    expect(all).toMatchObject({ total: 4, page: 1, limit: 1 });
    expect(all.items.map((route) => route.id)).toEqual([expected[0].id]);
    expect(
      (await routes.findAll({ page: 2, limit: 1 })).items.map(
        (route) => route.id,
      ),
    ).toEqual([expected[1].id]);
    expect(
      (await routes.findAll({ search: first.number })).items.map(
        (route) => route.id,
      ),
    ).toEqual([first.id]);
    expect(
      (await routes.findAll({ dateFrom: '2026-11-02' })).items
        .map((route) => route.id)
        .sort(),
    ).toEqual([second.id, third.id, fourth.id].sort());
    expect(
      (await routes.findAll({ dateTo: '2026-11-02' })).items
        .map((route) => route.id)
        .sort(),
    ).toEqual([first.id, second.id, fourth.id].sort());
    expect(
      (await routes.findAll({ status: 'assigned' })).items
        .map((route) => route.id)
        .sort(),
    ).toEqual([first.id, second.id, third.id].sort());
    expect(
      (
        await routes.findAll({
          search: 'ALPHA',
          dateFrom: '2026-11-02',
          dateTo: '2026-11-02',
          status: 'assigned',
        })
      ).items.map((route) => route.id),
    ).toEqual([second.id]);
    expect((await routes.findAll({ page: 20 })).items).toEqual([]);
    expect((await routes.findAll({ search: "%' OR true --" })).total).toBe(0);
    await expect(
      routes.findAll({ dateFrom: '2026-11-03', dateTo: '2026-11-01' }),
    ).rejects.toThrow(RangeError);
  });

  it('paginates deterministically by business number, not equal dates or insertion order', async () => {
    const repository = source.getRepository(RouteEntity);
    const fixtures = [
      { id: '00000000-0000-4000-8000-000000000003', number: 'MR-000123' },
      { id: '00000000-0000-4000-8000-000000000001', number: 'MR-1000000' },
      { id: '00000000-0000-4000-8000-000000000002', number: 'MR-999999' },
    ];
    await repository.insert(
      fixtures.map((fixture) => ({
        ...fixture,
        date: '2026-11-02',
        status: 'created' as const,
        startDistributionCenterId: center.id,
        endLogisticsPointId: point.id,
        startTime: '09:00',
        endTime: '10:30',
      })),
    );
    // number is UNIQUE, so a tie in the primary ordering field is invalid data.
    // Lexical number DESC intentionally differs from numeric-suffix or ID order.
    const expected = [fixtures[2].id, fixtures[1].id, fixtures[0].id];
    for (const page of [3, 1, 2, 1]) {
      const result = await routes.findAll({ page, limit: 1 });
      expect(result).toMatchObject({ total: 3, page, limit: 1 });
      expect(result.items.map((route) => route.id)).toEqual([
        expected[page - 1],
      ]);
    }
    expect(
      (await routes.findAll({ limit: 100 })).items.map((route) => route.id),
    ).toEqual(expected);
  });

  it('does not treat LIKE metacharacters as wildcards', async () => {
    await routes.create(input());
    expect((await routes.findAll({ search: '%' })).total).toBe(0);
    expect((await routes.findAll({ search: '_' })).total).toBe(0);
  });

  it.each([
    { startDistributionCenterId: null, startLogisticsPointId: null },
    { startDistributionCenterId: 'both', startLogisticsPointId: 'both' },
    { endDistributionCenterId: null, endLogisticsPointId: null },
    { endDistributionCenterId: 'both', endLogisticsPointId: 'both' },
    { status: 'unknown' },
    { startTime: '24:00' },
    { endTime: '10:30:01' },
  ])('enforces Route CHECK constraints: %j', async (changes) => {
    const saved = await routes.create(input());
    const normalized = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [
        key,
        value === 'both' ? center.id : value,
      ]),
    );
    await expect(
      source.getRepository(RouteEntity).update(saved.id, normalized),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });

  it('enforces unique business numbers and restricts referenced point deletion', async () => {
    const first = await routes.create(input());
    const second = await routes.create(input());
    await expect(
      source
        .getRepository(RouteEntity)
        .update(second.id, { number: first.number }),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
    await expect(
      source.getRepository(DistributionCenterEntity).delete(center.id),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
    await expect(
      source.getRepository(LogisticsPointEntity).delete(point.id),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
  });

  it.each([
    { latitude: 10, longitude: null },
    { latitude: null, longitude: 10 },
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: 181 },
    { latitude: NaN, longitude: 0 },
    { name: '   ' },
    { address: '' },
  ])(
    'enforces directory coordinate and nonblank checks: %j',
    async (changes) => {
      await expect(
        source
          .getRepository(DistributionCenterEntity)
          .update(center.id, changes),
      ).rejects.toMatchObject({ driverError: { code: '23514' } });
      await expect(
        source.getRepository(LogisticsPointEntity).update(point.id, changes),
      ).rejects.toMatchObject({ driverError: { code: '23514' } });
    },
  );

  it('retains directory types, nullable values and explicit status without inventing defaults', async () => {
    expect(center).toMatchObject({
      latitude: null,
      longitude: null,
      archivedAt: null,
    });
    await source
      .getRepository(LogisticsPointEntity)
      .update(point.id, { latitude: 55.75, longitude: 37.61 });
    expect(
      await source
        .getRepository(LogisticsPointEntity)
        .findOneBy({ id: point.id }),
    ).toMatchObject({
      latitude: 55.75,
      longitude: 37.61,
      schedule: 'Daily',
      status: 'active',
    });
    await expect(
      source
        .getRepository(LogisticsPointEntity)
        .insert({ name: 'No status', address: 'Address', schedule: '' }),
    ).rejects.toMatchObject({ driverError: { code: '23502' } });
  });
});
