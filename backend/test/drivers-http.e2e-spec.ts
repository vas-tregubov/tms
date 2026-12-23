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
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import type { DriverRecord } from '../src/modules/drivers/drivers.repository';
import { VehicleEntity } from '../src/modules/vehicles/vehicle.entity';

const driverInput = {
  firstName: 'Иван',
  lastName: 'Петров',
  phone: '+70000000001',
  status: 'unavailable',
} as const;

describe('Drivers HTTP API (PostgreSQL)', () => {
  const schema = `drivers_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let schemaCreated = false;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Drivers tests require tms_test');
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
      ],
    });
    await source.initialize();
    const [identity] = await source.query<{ database: string }[]>(
      'SELECT current_database() AS database',
    );
    if (identity.database !== 'tms_test')
      throw new Error('Drivers tests connected to the wrong database');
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

  const api = () => request(app.getHttpServer());
  const createDriver = async (input: Partial<DriverRecord> = {}) => {
    const response = await api()
      .post('/api/drivers')
      .send({ ...driverInput, ...input })
      .expect(201);
    const driver = response.body as DriverRecord;
    expect(response.get('Location')).toBe(`/api/drivers/${driver.id}`);
    return driver;
  };
  const driverPath = (id: string) => `/api/drivers/${id}`;

  it('creates a driver with a generated UUID and code and reads the persisted response from details and list', async () => {
    const driver = await createDriver();
    expect(driver).toEqual({
      ...driverInput,
      id: expect.stringMatching(
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
      ) as string,
      code: expect.stringMatching(/^В-[0-9]{4,}$/) as string,
      middleName: null,
    });
    const persisted = await source
      .getRepository(DriverEntity)
      .findOneByOrFail({ id: driver.id });
    expect(persisted).toMatchObject({ ...driver, archivedAt: null });
    await api().get(driverPath(driver.id)).expect(200, driver);
    await api()
      .get('/api/drivers')
      .query({ page: 1, limit: 1, search: driver.code })
      .expect(200, { items: [driver], total: 1, page: 1, limit: 1 });
    const other = await createDriver({ middleName: 'Иванович' });
    expect(other.phone).toBe(driver.phone);
    expect(other.middleName).toBe('Иванович');
    expect(other.id).not.toBe(driver.id);
    expect(other.code).not.toBe(driver.code);
  });

  it('updates only supplied fields, including explicitly clearing the middle name', async () => {
    const driver = await createDriver({ middleName: 'Иванович' });
    const updated = { ...driver, firstName: 'Пётр', status: 'available' };
    await api()
      .patch(driverPath(driver.id))
      .send({ firstName: updated.firstName, status: updated.status })
      .expect(200, updated);
    await api()
      .patch(driverPath(driver.id))
      .send({ middleName: null })
      .expect(200, { ...updated, middleName: null });
    await api()
      .get(driverPath(driver.id))
      .expect(200, { ...updated, middleName: null });
  });

  it('retains both changes when independent partial updates run concurrently', async () => {
    const driver = await createDriver();
    await Promise.all([
      api()
        .patch(driverPath(driver.id))
        .send({ firstName: 'Пётр' })
        .expect(200),
      api()
        .patch(driverPath(driver.id))
        .send({ phone: '+70000000002' })
        .expect(200),
    ]);
    await api()
      .get(driverPath(driver.id))
      .expect(200, {
        ...driver,
        firstName: 'Пётр',
        phone: '+70000000002',
      });
  });

  it('distinguishes malformed UUIDs, missing records and archived drivers', async () => {
    const archived = await createDriver();
    await source
      .getRepository(DriverEntity)
      .update(archived.id, { archivedAt: new Date() });
    await api().get(driverPath('malformed-id')).expect(400);
    await api()
      .patch(driverPath('malformed-id'))
      .send({ status: 'available' })
      .expect(400);
    for (const id of [randomUUID(), archived.id]) {
      const read = await api().get(driverPath(id)).expect(404);
      const update = await api()
        .patch(driverPath(id))
        .send({ status: 'available' })
        .expect(404);
      expect(read.body).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
      expect(update.body).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    }
    const unchanged = await source
      .getRepository(DriverEntity)
      .findOneByOrFail({ id: archived.id });
    expect(unchanged).toMatchObject(archived);
  });

  it('rejects invalid creation requests without inserting a row', async () => {
    const repository = source.getRepository(DriverEntity);
    const before = await repository.count();
    for (const input of [
      {},
      { ...driverInput, status: undefined },
      { ...driverInput, status: 'active' },
      { ...driverInput, firstName: ' \t ' },
      { ...driverInput, lastName: null },
      { ...driverInput, phone: 123 },
      { ...driverInput, middleName: 123 },
      { ...driverInput, id: randomUUID() },
      { ...driverInput, code: 'В-9000' },
      { ...driverInput, archivedAt: null },
    ]) {
      const response = await api().post('/api/drivers').send(input).expect(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
    expect(await repository.count()).toBe(before);
  });

  it('rejects empty and invalid patches without changing the saved driver', async () => {
    const driver = await createDriver();
    const empty = await api().patch(driverPath(driver.id)).send({}).expect(400);
    expect(empty.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: '$', code: 'EMPTY_PATCH' }],
    });
    for (const input of [
      { firstName: null },
      { lastName: null },
      { phone: null },
      { status: null },
      { status: 'active' },
      { phone: '   ' },
      { middleName: 'invalid\u0000text' },
      { firstName: 'Пётр', code: 'В-9000' },
      { id: randomUUID() },
      { archivedAt: null },
    ]) {
      const response = await api()
        .patch(driverPath(driver.id))
        .send(input)
        .expect(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
    await api().get(driverPath(driver.id)).expect(200, driver);
  });

  it('reflects edits to an assigned driver in existing trip details', async () => {
    const driver = await createDriver({ status: 'available' });
    const vehicle = await source.getRepository(VehicleEntity).save({
      registrationNumber: 'DRIVERS-1',
      type: 'Van',
      maxWeightKg: 1000,
      maxVolumeM3: 12,
      status: 'available',
    });
    const center = await new DistributionCentersRepository(source).create({
      name: 'Depot',
      city: 'Test city',
      address: 'Test street',
      status: 'available',
    });
    const point = { type: 'distribution-center', id: center.id };
    const route = await api()
      .post('/api/routes')
      .send({
        date: '2026-12-10',
        startPoint: point,
        endPoint: point,
        startTime: '09:00',
        endTime: '10:00',
      })
      .expect(201);
    const trip = await api()
      .post('/api/trips')
      .send({
        driverId: driver.id,
        vehicleId: vehicle.id,
        routeIds: [(route.body as { id: string }).id],
        startsAt: '2026-12-10T09:00:00Z',
        endsAt: '2026-12-10T10:00:00Z',
      })
      .expect(201);
    const changes = {
      firstName: 'Пётр',
      phone: '+70000000002',
      status: 'unavailable',
    };
    await api()
      .patch(driverPath(driver.id))
      .send(changes)
      .expect(200, { ...driver, ...changes });
    const details = await api()
      .get(`/api/trips/${(trip.body as { id: string }).id}`)
      .expect(200);
    expect(details.body).toMatchObject({
      status: 'assigned',
      driver: { ...driver, ...changes },
    });
  });
});
