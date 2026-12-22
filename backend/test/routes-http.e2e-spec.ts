import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { LogisticsPointsRepository } from '../src/modules/logistics-points/logistics-points.repository';
import { LogisticsPointEntity } from '../src/modules/logistics-points/logistics-point.entity';
import type { CreateRouteDto } from '../src/modules/routes/dto/create-route.dto';
import { RouteEntity } from '../src/modules/routes/route.entity';
import type { RoutesService } from '../src/modules/routes/routes.service';

type RouteResponse = Awaited<ReturnType<RoutesService['findById']>>;
type RouteListResponse = {
  items: Omit<RouteResponse, 'comment'>[];
  total: number;
  page: number;
  limit: number;
};

// HTTP contracts through the real AppModule, ValidationPipe, filter and PostgreSQL.
describe('Routes HTTP API', () => {
  const schema = `routes_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let centerId: string;
  let logisticsPointId: string;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Routes HTTP tests require tms_test');
    source = new DataSource({
      ...options,
      schema,
      extra: { options: `-c search_path=${schema},public` },
      migrations: [
        CreateRoutePersistence1795824000000,
        UnifyRoutePoints1796428800000,
        CreateTripDirectories1796860800000,
        UpdateDirectoryModel1799107200000,
      ],
    });
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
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
      if (source?.isInitialized)
        await source.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      if (app) await app.close();
      if (source?.isInitialized) await source.destroy();
    }
  });

  beforeEach(async () => {
    await source.query(
      `TRUNCATE "${schema}".routes, "${schema}".distribution_centers, "${schema}".logistics_points, "${schema}".points`,
    );
    const center = await new DistributionCentersRepository(source).create({
      city: 'Test city',
      status: 'available',
      name: 'Alpha Depot',
      address: 'Private directory address',
    });
    const point = await new LogisticsPointsRepository(source).create({
      city: 'Test city',
      name: 'Beta Point',
      address: 'Private directory address',
      schedule: 'Daily',
      status: 'available',
    });
    centerId = center.id;
    logisticsPointId = point.id;
  });

  const payload = (changes: Partial<CreateRouteDto> = {}): CreateRouteDto => ({
    date: '2026-11-02',
    startPoint: { type: 'distribution-center', id: centerId },
    endPoint: { type: 'logistics-point', id: logisticsPointId },
    startTime: '09:00',
    endTime: '10:30',
    comment: 'Original note',
    ...changes,
  });
  const create = async (changes: Partial<CreateRouteDto> = {}) => {
    const response = await request(app.getHttpServer())
      .post('/api/routes')
      .send(payload(changes))
      .expect(201);
    return response.body as RouteResponse;
  };
  const list = async (query: Record<string, string | number> = {}) => {
    const response = await request(app.getHttpServer())
      .get('/api/routes')
      .query(query)
      .expect(200);
    return response.body as RouteListResponse;
  };

  it('creates a persisted Route, returns only the HTTP projection and a working Location', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/routes')
      .send(payload())
      .expect(201);
    const route = response.body as RouteResponse;
    expect(centerId).not.toBe(logisticsPointId);
    expect(response.headers.location).toBe(`/api/routes/${route.id}`);
    expect(route.number).toMatch(/^MR-\d{6,}$/);
    expect(route).toMatchObject({
      date: '2026-11-02',
      status: 'created',
      startTime: '09:00',
      endTime: '10:30',
      comment: 'Original note',
      startPoint: {
        type: 'distribution-center',
        id: centerId,
        name: 'Alpha Depot',
      },
      endPoint: {
        type: 'logistics-point',
        id: logisticsPointId,
        name: 'Beta Point',
      },
    });
    expect(Object.keys(route).sort()).toEqual(
      [
        'id',
        'number',
        'date',
        'startPoint',
        'endPoint',
        'startTime',
        'endTime',
        'status',
        'comment',
      ].sort(),
    );
    expect(Object.keys(route.startPoint).sort()).toEqual([
      'id',
      'name',
      'type',
    ]);
    expect(Object.keys(route.endPoint).sort()).toEqual(['id', 'name', 'type']);
    expect(
      await source.getRepository(RouteEntity).findOneBy({ id: route.id }),
    ).toMatchObject({ number: route.number, comment: 'Original note' });
    await request(app.getHttpServer())
      .get(`/api/routes/${route.id}`)
      .expect(200)
      .expect(route);
  });

  it('accepts omitted/null comments and preserves an explicit empty note', async () => {
    for (const comment of [undefined, null, '']) {
      const saved = await create({ comment });
      expect(saved.comment).toBe(comment ?? null);
    }
  });

  it('returns an empty list with contract pagination defaults', async () => {
    expect(await list()).toEqual({ items: [], total: 0, page: 1, limit: 20 });
  });

  it('returns summaries, stable pages and empty out-of-range pages', async () => {
    const saved = [await create(), await create(), await create()];
    const expected = [...saved].sort((a, b) =>
      b.number.localeCompare(a.number),
    );
    expect(await list()).toMatchObject({ total: 3, page: 1, limit: 20 });
    const first = await list({ page: 1, limit: 2 });
    expect(first.items.map((route) => route.id)).toEqual(
      expected.slice(0, 2).map((route) => route.id),
    );
    expect(Object.keys(first.items[0]).sort()).toEqual(
      [
        'id',
        'number',
        'date',
        'startPoint',
        'endPoint',
        'startTime',
        'endTime',
        'status',
      ].sort(),
    );
    expect(
      (await list({ page: 2, limit: 2 })).items.map((route) => route.id),
    ).toEqual([expected[2].id]);
    expect(await list({ page: 3, limit: 2 })).toEqual({
      items: [],
      total: 3,
      page: 3,
      limit: 2,
    });
  });

  it('applies each inclusive date/status filter and their combination through HTTP', async () => {
    const first = await create({ date: '2026-11-01' });
    const second = await create({ date: '2026-11-02' });
    const third = await create({ date: '2026-11-03' });
    const fourth = await create({ date: '2026-11-02' });
    await source
      .getRepository(RouteEntity)
      .update([first.id, second.id, third.id], { status: 'assigned' });
    for (const [query, expected] of [
      [{ dateFrom: '2026-11-02' }, [second.id, third.id, fourth.id]],
      [{ dateTo: '2026-11-02' }, [first.id, second.id, fourth.id]],
      [{ status: 'assigned' }, [first.id, second.id, third.id]],
      [
        { dateFrom: '2026-11-02', dateTo: '2026-11-02', status: 'assigned' },
        [second.id],
      ],
    ] as const) {
      const result = await list(query);
      expect(result.items.map((route) => route.id).sort()).toEqual(
        [...expected].sort(),
      );
      expect(result.total).toBe(expected.length);
    }
  });

  it('searches business number and names in either endpoint directory', async () => {
    const first = await create();
    const second = await create({
      startPoint: { type: 'logistics-point', id: logisticsPointId },
      endPoint: { type: 'distribution-center', id: centerId },
    });
    for (const search of ['  aLpHa  ', 'bEtA'])
      expect((await list({ search })).total).toBe(2);
    expect(
      (await list({ search: first.number })).items.map((route) => route.id),
    ).toEqual([first.id]);
    expect((await list({ search: 'not-found' })).items).toEqual([]);
    expect((await list({ search: second.number })).total).toBe(1);
  });

  it.each([
    { page: 0 },
    { page: 1.5 },
    { page: 'invalid' },
    { limit: 0 },
    { limit: 101 },
    { page: Number.MAX_SAFE_INTEGER, limit: 100 },
    { status: 'unknown' },
    { dateFrom: '2026-02-30' },
    { dateTo: '2026-11-02T00:00:00Z' },
    { dateFrom: '2026-11-03', dateTo: '2026-11-01' },
    { sort: 'date' },
  ])('rejects invalid or unknown list parameters: %j', async (query) => {
    const response = await request(app.getHttpServer())
      .get('/api/routes')
      .query(query)
      .expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it.each(['not-a-uuid', 'MR-000123'])(
    'rejects non-technical IDs on read and patch: %s',
    async (id) => {
      await request(app.getHttpServer())
        .get(`/api/routes/${id}`)
        .expect(400)
        .expect({
          code: 'BAD_REQUEST',
          message: 'The request could not be processed.',
        });
      await request(app.getHttpServer())
        .patch(`/api/routes/${id}`)
        .send({ comment: 'Changed' })
        .expect(400);
    },
  );

  it('returns the error contract for unknown UUIDs', async () => {
    const expected = {
      code: 'RESOURCE_NOT_FOUND',
      message: 'The requested resource was not found.',
    };
    await request(app.getHttpServer())
      .get(`/api/routes/${randomUUID()}`)
      .expect(404)
      .expect(expected);
    await request(app.getHttpServer())
      .patch(`/api/routes/${randomUUID()}`)
      .send({ comment: null })
      .expect(404)
      .expect(expected);
  });

  it.each(['date', 'startPoint', 'endPoint', 'startTime', 'endTime'] as const)(
    'rejects a missing required POST field: %s',
    async (field) => {
      const body: Partial<CreateRouteDto> = payload();
      delete body[field];
      await request(app.getHttpServer())
        .post('/api/routes')
        .send(body)
        .expect(400);
      expect(await source.getRepository(RouteEntity).count()).toBe(0);
    },
  );

  it.each([
    { date: '2026-02-30' },
    { date: '2026-11-02T00:00:00Z' },
    { startTime: '24:00' },
    { endTime: '10:30:01' },
    { startTime: 9 },
    { comment: 123 },
    { id: 'forged' },
    { number: 'MR-999999' },
    { status: 'assigned' },
    { startPoint: { type: 'other', id: 'unknown' } },
    { endPoint: { type: 'logistics-point' } },
    { endPoint: [] },
  ])('rejects invalid POST fields without persistence: %j', async (changes) => {
    const response = await request(app.getHttpServer())
      .post('/api/routes')
      .send({ ...payload(), ...changes })
      .expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(await source.getRepository(RouteEntity).count()).toBe(0);
  });

  it.each(['startPoint', 'endPoint'] as const)(
    'rejects unknown nested fields on a valid %s reference for POST and PATCH',
    async (field) => {
      const reference = { ...payload()[field], extra: 'unexpected' };
      const created = await request(app.getHttpServer())
        .post('/api/routes')
        .send({ ...payload(), [field]: reference })
        .expect(400);
      expect(created.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: `${field}.extra`, code: 'UNKNOWN_PROPERTY' }],
      });
      expect(await source.getRepository(RouteEntity).count()).toBe(0);

      const saved = await create();
      const before = await source
        .getRepository(RouteEntity)
        .findOneByOrFail({ id: saved.id });
      const updated = await request(app.getHttpServer())
        .patch(`/api/routes/${saved.id}`)
        .send({ comment: 'Must not persist', [field]: reference })
        .expect(400);
      expect(updated.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: `${field}.extra`, code: 'UNKNOWN_PROPERTY' }],
      });
      expect(
        await source
          .getRepository(RouteEntity)
          .findOneByOrFail({ id: saved.id }),
      ).toEqual(before);
    },
  );

  it('rejects an ID from the wrong directory without inserting or changing a Route', async () => {
    const center = await new DistributionCentersRepository(source).create({
      city: 'Test city',
      status: 'available',
      name: 'DC only',
      address: 'Test depot address',
    });
    expect(
      await source
        .getRepository(LogisticsPointEntity)
        .findOneBy({ id: center.id }),
    ).toBeNull();
    const wrongReference = { type: 'logistics-point', id: center.id };
    const created = await request(app.getHttpServer())
      .post('/api/routes')
      .send({ ...payload(), endPoint: wrongReference })
      .expect(400);
    expect(created.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(await source.getRepository(RouteEntity).count()).toBe(0);

    const saved = await create();
    const before = await source
      .getRepository(RouteEntity)
      .findOneByOrFail({ id: saved.id });
    const updated = await request(app.getHttpServer())
      .patch(`/api/routes/${saved.id}`)
      .send({ comment: 'Must not persist', endPoint: wrongReference })
      .expect(400);
    expect(updated.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(
      await source.getRepository(RouteEntity).findOneByOrFail({ id: saved.id }),
    ).toEqual(before);
    expect(await source.getRepository(RouteEntity).count()).toBe(1);
  });

  it.each(['distribution-center', 'logistics-point'] as const)(
    'returns 400 for unresolved %s references without leaking SQL',
    async (type) => {
      for (const id of [randomUUID(), 'opaque-unknown']) {
        const response = await request(app.getHttpServer())
          .post('/api/routes')
          .send({ ...payload(), endPoint: { type, id } })
          .expect(400);
        expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
        expect(JSON.stringify(response.body)).not.toMatch(
          /SELECT|INSERT|SQLSTATE|constraint|stack|password|query/i,
        );
      }
      expect(await source.getRepository(RouteEntity).count()).toBe(0);
    },
  );

  it('patches editable fields, preserves identity, and respects omission/null semantics', async () => {
    const saved = await create();
    const response = await request(app.getHttpServer())
      .patch(`/api/routes/${saved.id}`)
      .send({
        startTime: '08:15',
        endTime: '11:45',
        endPoint: { type: 'distribution-center', id: centerId },
      })
      .expect(200);
    expect(response.body).toMatchObject({
      id: saved.id,
      number: saved.number,
      status: saved.status,
      date: saved.date,
      comment: saved.comment,
      startTime: '08:15',
      endTime: '11:45',
      endPoint: {
        type: 'distribution-center',
        id: centerId,
        name: 'Alpha Depot',
      },
    });
    const cleared = await request(app.getHttpServer())
      .patch(`/api/routes/${saved.id}`)
      .send({ comment: null })
      .expect(200);
    expect(cleared.body).toMatchObject({ comment: null, startTime: '08:15' });
    await request(app.getHttpServer())
      .get(`/api/routes/${saved.id}`)
      .expect(200)
      .expect(cleared.body as RouteResponse);
    expect(
      await source.getRepository(RouteEntity).findOneBy({ id: saved.id }),
    ).toMatchObject({
      endPointId: centerId,
      comment: null,
    });
  });

  it.each([
    {},
    { date: null },
    { startTime: null },
    { endTime: null },
    { startPoint: null },
    { endPoint: null },
    { id: 'forged' },
    { number: 'forged' },
    { status: 'completed' },
    { date: '2026-02-30' },
    { endTime: '24:00' },
    { comment: 123 },
    { startPoint: { type: 'distribution-center' } },
  ])(
    'rejects invalid PATCH without modifying the Route: %j',
    async (changes) => {
      const saved = await create();
      await request(app.getHttpServer())
        .patch(`/api/routes/${saved.id}`)
        .send(changes)
        .expect(400);
      await request(app.getHttpServer())
        .get(`/api/routes/${saved.id}`)
        .expect(200)
        .expect(saved);
    },
  );

  it('keeps all fields unchanged after a PATCH with a missing point reference', async () => {
    const saved = await create();
    const response = await request(app.getHttpServer())
      .patch(`/api/routes/${saved.id}`)
      .send({
        comment: 'Must not persist',
        endPoint: { type: 'logistics-point', id: randomUUID() },
      })
      .expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    await request(app.getHttpServer())
      .get(`/api/routes/${saved.id}`)
      .expect(200)
      .expect(saved);
  });

  it.each([
    ['completed', 'ROUTE_COMPLETED'],
    ['assigned', 'BUSINESS_RULE_NOT_APPROVED'],
    ['intransit', 'BUSINESS_RULE_NOT_APPROVED'],
  ] as const)('returns safe 409 %s update conflicts', async (status, code) => {
    const saved = await create();
    await source.getRepository(RouteEntity).update(saved.id, { status });
    const response = await request(app.getHttpServer())
      .patch(`/api/routes/${saved.id}`)
      .send({ comment: 'Must not persist' })
      .expect(409);
    expect(response.body).toMatchObject({ code });
    expect(Object.keys(response.body as object).sort()).toEqual([
      'code',
      'message',
    ]);
    expect(
      await source.getRepository(RouteEntity).findOneBy({ id: saved.id }),
    ).toMatchObject({ status, comment: 'Original note' });
  });
});
