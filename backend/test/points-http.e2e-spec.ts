import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, SelectQueryBuilder } from 'typeorm';

import { AppModule } from '../src/app.module';
import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { LogisticsPointsRepository } from '../src/modules/logistics-points/logistics-points.repository';
import { PointEntity } from '../src/modules/points/point.entity';
import { PointsRepository } from '../src/modules/points/points.repository';

type PointSummary = Pick<PointEntity, 'id' | 'type'> & { name: string };
type PointsPage = {
  items: PointSummary[];
  total: number;
  page: number;
  limit: number;
};

// HTTP contracts through the real AppModule, ValidationPipe, filter and PostgreSQL.
describe('Points HTTP API', () => {
  const schema = `points_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let centerId: string;
  let logisticsPointId: string;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Points HTTP tests require tms_test');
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
    const [identity] = await source.query<{ database: string }[]>(
      'SELECT current_database() AS database',
    );
    if (identity.database !== 'tms_test') {
      await source.destroy();
      throw new Error('Wrong connected database');
    }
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
    centerId = (
      await new DistributionCentersRepository(source).create({
        name: 'Alpha Depot',
        city: 'City',
        address: 'Private address',
        status: 'available',
      })
    ).id;
    logisticsPointId = (
      await new LogisticsPointsRepository(source).create({
        name: 'Beta Point',
        city: 'City',
        address: 'Private address',
        schedule: 'Daily',
        status: 'unavailable',
      })
    ).id;
  });
  afterEach(() => jest.restoreAllMocks());

  const list = async (query = ''): Promise<PointsPage> => {
    const result = await request(app.getHttpServer())
      .get(`/api/points${query}`)
      .expect(200);
    return result.body as PointsPage;
  };

  it('returns both categories with global UUIDs and only PointSummary fields', async () => {
    expect(await list()).toEqual({
      items: [
        { type: 'distribution-center', id: centerId, name: 'Alpha Depot' },
        { type: 'logistics-point', id: logisticsPointId, name: 'Beta Point' },
      ],
      total: 2,
      page: 1,
      limit: 20,
    });
    for (const row of (await list()).items) {
      expect(row.id).toMatch(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
      expect(Object.keys(row).sort()).toEqual(['id', 'name', 'type']);
    }
  });

  it('searches either category by name, case-insensitively, and trims the query', async () => {
    expect(
      (await list('?search=%20aLPHa%20')).items.map((row) => row.id),
    ).toEqual([centerId]);
    expect((await list('?search=beta')).items.map((row) => row.id)).toEqual([
      logisticsPointId,
    ]);
    expect((await list('?search=missing')).total).toBe(0);
    expect((await list('?search=Private')).total).toBe(0);
    expect((await list('?search=%20%20')).total).toBe(2);
  });

  it('treats SQL wildcard and injection characters as literal search input', async () => {
    await new DistributionCentersRepository(source).create({
      name: 'Literal %_\\ name',
      city: 'City',
      address: 'Address',
      status: 'available',
    });
    expect(
      (await list('?search=' + encodeURIComponent('%_\\'))).items.map(
        (row) => row.name,
      ),
    ).toEqual(['Literal %_\\ name']);
    expect(
      (await list('?search=' + encodeURIComponent("' OR 1=1 --"))).total,
    ).toBe(0);
  });

  it('paginates a deterministic name/id order across categories', async () => {
    await source.query('UPDATE distribution_centers SET name=$1', ['Same']);
    await source.query('UPDATE logistics_points SET name=$1', ['Same']);
    const ids = [centerId, logisticsPointId].sort();
    expect((await list('?page=1&limit=1')).items.map((row) => row.id)).toEqual([
      ids[0],
    ]);
    expect((await list('?page=2&limit=1')).items.map((row) => row.id)).toEqual([
      ids[1],
    ]);
    expect(await list('?page=3&limit=1')).toEqual({
      items: [],
      total: 2,
      page: 3,
      limit: 1,
    });
    expect((await list('?page=1&limit=1')).items.map((row) => row.id)).toEqual([
      ids[0],
    ]);
  });

  it('excludes archived records of both types while retaining unavailable records', async () => {
    await source.query('UPDATE distribution_centers SET status=$1', [
      'unavailable',
    ]);
    expect((await list()).total).toBe(2);
    await source.query('UPDATE distribution_centers SET archived_at=now()');
    expect((await list()).items.map((row) => row.id)).toEqual([
      logisticsPointId,
    ]);
    await source.query('UPDATE logistics_points SET archived_at=now()');
    expect((await list()).total).toBe(0);
  });

  it('keeps total and items on one snapshot when a point is archived between reads', async () => {
    // Preserve the real method; the wrapper explicitly forwards its query builder as this.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const getCount = SelectQueryBuilder.prototype.getCount;
    let archived = false;
    jest
      .spyOn(SelectQueryBuilder.prototype, 'getCount')
      .mockImplementation(async function (
        this: SelectQueryBuilder<PointEntity>,
      ) {
        const count = await getCount.call(this);
        // Commit on another connection after the count, before the page query.
        await source.query(
          'UPDATE distribution_centers SET archived_at=now() WHERE id=$1',
          [centerId],
        );
        archived = true;
        return count;
      });
    const page = await list();
    expect(archived).toBe(true);
    expect(page.total).toBe(2);
    expect(page.items.map((row) => row.id)).toEqual([
      centerId,
      logisticsPointId,
    ]);
    jest.restoreAllMocks();
    expect(await list()).toMatchObject({
      total: 1,
      items: [{ id: logisticsPointId }],
    });
  });

  it('rejects U+0000 before reaching persistence', async () => {
    const findAll = jest.spyOn(app.get(PointsRepository), 'findAll');
    const result = await request(app.getHttpServer())
      .get('/api/points?search=' + encodeURIComponent('Alpha\u0000Depot'))
      .expect(400);
    expect(result.body as object).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(findAll).not.toHaveBeenCalled();
  });

  it('returns an empty page for an empty point registry', async () => {
    await source.query(
      'TRUNCATE routes,distribution_centers,logistics_points,points',
    );
    expect(await list()).toEqual({ items: [], total: 0, page: 1, limit: 20 });
  });

  it.each([
    'page=0',
    'page=-1',
    'page=text',
    'page=1.5',
    'limit=0',
    'limit=101',
    'limit=text',
    'search[]=a',
    'page[]=1',
    'type=logistics-point',
    'unknown=x',
    'page=9007199254740991&limit=100',
  ])('rejects invalid query %s', async (query) => {
    const result = await request(app.getHttpServer())
      .get('/api/points?' + query)
      .expect(400);
    expect(result.body as object).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('redacts unexpected persistence errors through the existing HTTP filter', async () => {
    jest
      .spyOn(app.get(PointsRepository), 'findAll')
      .mockRejectedValue(new Error('Private SQL and credentials'));
    const result = await request(app.getHttpServer())
      .get('/api/points')
      .expect(500);
    expect(result.body as object).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    });
  });
});
