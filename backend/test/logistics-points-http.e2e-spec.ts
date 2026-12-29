import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { SimplifyTripRouteAssignments1798761600000 } from '../src/infrastructure/database/migrations/1798761600000-SimplifyTripRouteAssignments';
import { RemoveDriverPhoneUniqueness1798848000000 } from '../src/infrastructure/database/migrations/1798848000000-RemoveDriverPhoneUniqueness';
import { CreateStatusHistory1798934400000 } from '../src/infrastructure/database/migrations/1798934400000-CreateStatusHistory';
import { EnsureStatusHistoryChecks1799020800000 } from '../src/infrastructure/database/migrations/1799020800000-EnsureStatusHistoryChecks';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { EnforceVehicleConstraints1799280000000 } from '../src/infrastructure/database/migrations/1799280000000-EnforceVehicleConstraints';
import { NormalizeVehicleRegistration1799366400000 } from '../src/infrastructure/database/migrations/1799366400000-NormalizeVehicleRegistration';
import { LogisticsPointEntity } from '../src/modules/logistics-points/logistics-point.entity';
import { PointEntity } from '../src/modules/points/point.entity';
import { RouteEntity } from '../src/modules/routes/route.entity';

const input = {
  name: 'Depot',
  city: 'Moscow',
  address: 'Main street',
  schedule: 'Mon–Fri, 09:00–18:00',
  status: 'unavailable',
} as const;

describe('Logistics Points HTTP API (PostgreSQL)', () => {
  const schema = `lp_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let schemaCreated = false;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Logistics Points tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: [
        CreateRoutePersistence1795824000000,
        UnifyRoutePoints1796428800000,
        CreateTripDirectories1796860800000,
        CreateTrips1796860801000,
        SimplifyTripRouteAssignments1798761600000,
        RemoveDriverPhoneUniqueness1798848000000,
        CreateStatusHistory1798934400000,
        EnsureStatusHistoryChecks1799020800000,
        UpdateDirectoryModel1799107200000,
        EnforceVehicleConstraints1799280000000,
        NormalizeVehicleRegistration1799366400000,
      ],
    });
    await source.initialize();
    const [identity] = await source.query<{ database: string }[]>(
      'SELECT current_database() AS database',
    );
    if (identity.database !== 'tms_test')
      throw new Error('Logistics Points tests connected to the wrong database');
    await source.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    await source.runMigrations();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DataSource)
      .useValue(source)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  }, 30_000);

  afterAll(async () => {
    try {
      if (schemaCreated) await source.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await app?.close();
      if (source?.isInitialized) await source.destroy();
    }
  });

  const path = '/api/logistics-points';
  const api = () => request(app.getHttpServer());
  const create = async (changes: Record<string, unknown> = {}) => {
    const response = await api()
      .post(path)
      .send({ ...input, ...changes })
      .expect(201);
    const point = response.body as Pick<
      LogisticsPointEntity,
      | 'id'
      | 'code'
      | 'name'
      | 'city'
      | 'address'
      | 'latitude'
      | 'longitude'
      | 'schedule'
      | 'status'
    >;
    expect(response.headers.location).toBe(`${path}/${point.id}`);
    return point;
  };

  it('creates a point and its Point with a shared UUID and rolls back a failed insert', async () => {
    const point = await create({ city: '  Moscow  ' });
    expect(point).toEqual({
      ...input,
      id: point.id,
      code: point.code,
      latitude: null,
      longitude: null,
    });
    expect(point.code).toMatch(/^ЛТ-[0-9]{4,}$/);
    await api().get(`${path}/${point.id}`).expect(200, point);
    const points = source.getRepository(PointEntity);
    expect(await points.findOneByOrFail({ id: point.id })).toMatchObject({
      type: 'logistics-point',
    });
    const before = await points.count();
    await source.query(
      "ALTER TABLE logistics_points ADD CHECK (name <> 'Force rollback')",
    );
    await api()
      .post(path)
      .send({ ...input, name: 'Force rollback' })
      .expect(500);
    expect(await points.count()).toBe(before);
    expect(
      await source
        .getRepository(LogisticsPointEntity)
        .existsBy({ name: 'Force rollback' }),
    ).toBe(false);
  });

  it('searches by code, name, city and address and pages ties by UUID', async () => {
    const a = await create({
      name: 'Paged test',
      city: 'Rare-City',
      address: 'Rare%_Address',
    });
    const b = await create({ name: 'Paged test', address: 'RareXYAddress' });
    const sorted = [a, b].sort((first, second) =>
      first.id.localeCompare(second.id),
    );
    for (const [index, item] of sorted.entries()) {
      await api()
        .get(path)
        .query({ search: ' PaGeD TEST ', limit: 1, page: index + 1 })
        .expect(200, { items: [item], total: 2, limit: 1, page: index + 1 });
    }
    for (const search of [a.code, 'rare-city', '%_']) {
      await api()
        .get(path)
        .query({ search })
        .expect(200, { items: [a], total: 1, limit: 20, page: 1 });
    }
    await api().get(path).query({ page: 0 }).expect(400);
    await api().get(path).query({ limit: 101 }).expect(400);
    await api().get(path).query({ sort: 'city' }).expect(400);
  });

  it('keeps items and total consistent when a point is renamed between the page and count queries', async () => {
    const point = await create({ name: 'Snapshot before rename' });
    const renamed = { ...point, name: 'Snapshot after rename' };
    const query = { search: point.name, limit: 1 };
    const createQueryRunner = source.createQueryRunner.bind(source);
    let renamedBetweenReads = false;
    const runners = jest
      .spyOn(source, 'createQueryRunner')
      .mockImplementation((mode) => {
        const runner = createQueryRunner(mode);
        // The proxy forwards the original receiver to the query method.
        // eslint-disable-next-line @typescript-eslint/unbound-method
        runner.query = new Proxy(runner.query, {
          async apply(execute, receiver: unknown, args: unknown[]) {
            const result: unknown = await Reflect.apply(
              execute,
              receiver,
              args,
            );
            const [sql, parameters] = args;
            if (
              !renamedBetweenReads &&
              typeof sql === 'string' &&
              sql.startsWith('SELECT') &&
              sql.includes('LIMIT 1') &&
              Array.isArray(parameters) &&
              parameters.includes(`%${point.name}%`)
            ) {
              // Let PATCH commit on another connection before the list query counts its matches.
              renamedBetweenReads = true;
              await api()
                .patch(`${path}/${point.id}`)
                .send({ name: renamed.name })
                .expect(200, renamed);
            }
            return result;
          },
        });
        return runner;
      });
    try {
      await api()
        .get(path)
        .query(query)
        .expect(200, { items: [point], total: 1, page: 1, limit: 1 });
      expect(renamedBetweenReads).toBe(true);
    } finally {
      runners.mockRestore();
    }
    await api()
      .get(path)
      .query(query)
      .expect(200, { items: [], total: 0, page: 1, limit: 1 });
  });

  it('supports coordinate boundaries, retention and clearing', async () => {
    const point = await create({ latitude: -90, longitude: 180 });
    const url = `${path}/${point.id}`;
    const updated = { ...point, city: 'Kazan', status: 'available' };
    await api()
      .patch(url)
      .send({ city: ' Kazan ', status: 'available' })
      .expect(200, updated);
    await api()
      .patch(url)
      .send({ latitude: 0, longitude: 0 })
      .expect(200, { ...updated, latitude: 0, longitude: 0 });
    await api()
      .patch(url)
      .send({ latitude: null, longitude: null })
      .expect(200, { ...updated, latitude: null, longitude: null });
  });

  it('rejects invalid coordinates, fields and identifiers and hides archived points', async () => {
    const point = await create();
    const url = `${path}/${point.id}`;
    for (const changes of [
      { latitude: 1 },
      { longitude: null },
      { latitude: null, longitude: 1 },
      { latitude: 91, longitude: 0 },
      { latitude: 0, longitude: -181 },
      { latitude: '0', longitude: 0 },
      { city: ' ' },
      { name: null },
      { address: ' ' },
      { status: 'invalid' },
      { code: 'ЛТ-9999' },
      { id: point.id },
    ]) {
      await api()
        .post(path)
        .send({ ...input, ...changes })
        .expect(400);
      await api().patch(url).send(changes).expect(400);
    }
    await api()
      .post(path)
      .send({ name: 'Missing required fields' })
      .expect(400);
    await api().patch(url).send({}).expect(400);
    await api().get(url).expect(200, point);
    await api().get(`${path}/bad`).expect(400);
    await api().patch(`${path}/bad`).send({ name: 'New' }).expect(400);
    await api().get(`${path}/${randomUUID()}`).expect(404);
    await source
      .getRepository(LogisticsPointEntity)
      .update(point.id, { archivedAt: new Date() });
    await api().get(url).expect(404);
    await api().patch(url).send({ name: 'New' }).expect(404);
    await api()
      .get(path)
      .query({ search: point.code })
      .expect(200, { items: [], total: 0, limit: 20, page: 1 });
  });

  it('treats schedule as required free text and permits empty strings', async () => {
    const { schedule, ...withoutSchedule } = input;
    await api().post(path).send(withoutSchedule).expect(400);
    const point = await create({ schedule: '' });
    expect(point.schedule).toBe('');
    const url = `${path}/${point.id}`;
    for (const invalid of [null, 123, 'bad\u0000text']) {
      await api()
        .post(path)
        .send({ ...input, schedule: invalid })
        .expect(400);
      await api().patch(url).send({ schedule: invalid }).expect(400);
    }
    await api()
      .patch(url)
      .send({ schedule })
      .expect(200, { ...point, schedule });
    await api()
      .get(url)
      .expect(200, { ...point, schedule });
  });

  it('blocks renaming either endpoint of a completed route without applying other edits', async () => {
    const start = await create({ name: 'Start depot' });
    const end = await create({ name: 'End depot' });
    const route = await source.getRepository(RouteEntity).save({
      startPointId: start.id,
      endPointId: end.id,
      status: 'created',
      date: '2026-12-10',
      startTime: '09:00',
      endTime: '10:00',
    });
    const changedStart = { ...start, name: 'Start before completion' };
    await api()
      .patch(`${path}/${start.id}`)
      .send({ name: changedStart.name })
      .expect(200, changedStart);
    await source
      .getRepository(RouteEntity)
      .update(route.id, { status: 'completed' });
    for (const point of [changedStart, end]) {
      const url = `${path}/${point.id}`;
      const conflict = await api()
        .patch(url)
        .send({ name: 'New depot', city: 'Kazan' })
        .expect(409);
      expect(conflict.body).toMatchObject({
        code: 'BUSINESS_RULE_NOT_APPROVED',
      });
      await api().get(url).expect(200, point);
      await api()
        .patch(url)
        .send({ name: point.name, city: 'Kazan' })
        .expect(200, { ...point, city: 'Kazan' });
    }
  });
});
