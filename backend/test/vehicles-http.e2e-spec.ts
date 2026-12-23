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
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import { VehicleEntity } from '../src/modules/vehicles/vehicle.entity';
import type { VehicleRecord } from '../src/modules/vehicles/vehicles.repository';

const vehicleInput = {
  registrationNumber: 'API-1',
  type: 'Van',
  maxWeightKg: 3500,
  maxVolumeM3: 18.5,
  status: 'unavailable',
} as const;

describe('Vehicles HTTP API (PostgreSQL)', () => {
  const schema = `vehicles_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let schemaCreated = false;
  let sequence = 0;

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Vehicles tests require tms_test');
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
      throw new Error('Vehicles tests connected to the wrong database');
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
  const createVehicle = async (input: Partial<VehicleRecord> = {}) => {
    const response = await api()
      .post('/api/vehicles')
      .send({
        ...vehicleInput,
        registrationNumber: `API-${++sequence}`,
        ...input,
      })
      .expect(201);
    const vehicle = response.body as VehicleRecord;
    expect(response.get('Location')).toBe(`/api/vehicles/${vehicle.id}`);
    return vehicle;
  };
  const vehiclePath = (id: string) => `/api/vehicles/${id}`;

  it('migrates existing data safely, rejects invalid legacy data and supports rollback', async () => {
    await source.undoLastMigration();
    await source.undoLastMigration();
    const repository = source.getRepository(VehicleEntity);
    const legacy = await repository.save({
      ...vehicleInput,
      registrationNumber: 'Legacy',
      maxWeightKg: -1,
    });
    await expect(source.runMigrations()).rejects.toThrow(
      'nonnegative capacities',
    );
    expect(
      (await repository.findOneByOrFail({ id: legacy.id })).maxWeightKg,
    ).toBe(-1);
    await repository.update(legacy.id, { maxWeightKg: 0 });
    const duplicate = await repository.save({
      ...vehicleInput,
      registrationNumber: 'legacy',
    });
    await expect(source.runMigrations()).rejects.toThrow(
      'unique case-insensitive',
    );
    expect(await repository.count()).toBe(2);
    await repository.update(duplicate.id, { archivedAt: new Date() });
    await source.runMigrations();
    expect(
      (await repository.findOneByOrFail({ id: legacy.id })).registrationNumber,
    ).toBe('Legacy');
    await expect(
      repository.update(legacy.id, { maxWeightKg: -1 }),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
    await source.undoLastMigration();
    await source.undoLastMigration();
    await repository.update(legacy.id, { maxVolumeM3: -1 });
    await expect(source.runMigrations()).rejects.toThrow(
      'nonnegative capacities',
    );
    await repository.update(legacy.id, { maxVolumeM3: 0 });
    await source.runMigrations();
  });

  it('normalizes legacy numbers and stops before changing duplicate or blank records', async () => {
    await source.undoLastMigration();
    const repository = source.getRepository(VehicleEntity);
    const first = await repository.save({
      ...vehicleInput,
      registrationNumber: '  Migration-ABC\t\u00a0',
    });
    const duplicate = await repository.save({
      ...vehicleInput,
      registrationNumber: 'migration-abc',
    });
    await expect(source.runMigrations()).rejects.toThrow(
      'duplicate active numbers',
    );
    expect(
      (await repository.findOneByOrFail({ id: first.id })).registrationNumber,
    ).toBe('  Migration-ABC\t\u00a0');
    await repository.update(duplicate.id, { archivedAt: new Date() });
    const blank = await repository.save({
      ...vehicleInput,
      registrationNumber: '\t\u00a0',
    });
    await expect(source.runMigrations()).rejects.toThrow('nonblank numbers');
    await repository.delete(blank.id);
    await source.runMigrations();
    expect(
      (await repository.findOneByOrFail({ id: first.id })).registrationNumber,
    ).toBe('Migration-ABC');
    expect(
      (await repository.findOneByOrFail({ id: duplicate.id }))
        .registrationNumber,
    ).toBe('migration-abc');
    await expect(
      repository.update(first.id, { registrationNumber: ' spaced ' }),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });

  it('trims registration on POST and PATCH and rejects padded case variants', async () => {
    const vehicle = await createVehicle({
      registrationNumber: ' \tABC\u00a0\ufeff',
    });
    expect(vehicle.registrationNumber).toBe('ABC');
    expect(
      (
        await source
          .getRepository(VehicleEntity)
          .findOneByOrFail({ id: vehicle.id })
      ).registrationNumber,
    ).toBe('ABC');
    await api()
      .post('/api/vehicles')
      .send({ ...vehicleInput, registrationNumber: ' abc ' })
      .expect(409);
    const other = await createVehicle();
    await api()
      .patch(vehiclePath(other.id))
      .send({ registrationNumber: '\tabc ' })
      .expect(409);
    await api().get(vehiclePath(other.id)).expect(200, other);
    await api()
      .patch(vehiclePath(other.id))
      .send({ registrationNumber: '  Trimmed-PATCH\n' })
      .expect(200, { ...other, registrationNumber: 'Trimmed-PATCH' });
    await api()
      .get(vehiclePath(other.id))
      .expect(200, { ...other, registrationNumber: 'Trimmed-PATCH' });
    const results = await Promise.all(
      [' Padded-Race ', '\tpadded-race\n'].map((registrationNumber) =>
        api()
          .post('/api/vehicles')
          .send({ ...vehicleInput, registrationNumber }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
  });

  it('creates, reads and lists persisted vehicles with server-generated identifiers', async () => {
    const vehicle = await createVehicle();
    expect(vehicle.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(vehicle.code).toMatch(/^ТС-[0-9]{4,}$/);
    expect(vehicle).toMatchObject({
      type: 'Van',
      maxWeightKg: 3500,
      maxVolumeM3: 18.5,
      status: 'unavailable',
    });
    expect(Object.keys(vehicle).sort()).toEqual(
      [
        'id',
        'code',
        'registrationNumber',
        'type',
        'maxWeightKg',
        'maxVolumeM3',
        'status',
      ].sort(),
    );
    expect(
      await source
        .getRepository(VehicleEntity)
        .findOneByOrFail({ id: vehicle.id }),
    ).toMatchObject(vehicle);
    await api().get(vehiclePath(vehicle.id)).expect(200, vehicle);
    await api()
      .get('/api/vehicles')
      .query({ search: vehicle.code, limit: 1 })
      .expect(200, { items: [vehicle], total: 1, page: 1, limit: 1 });
  });

  it('preserves omitted fields and returns numeric fractional volume on PATCH', async () => {
    const vehicle = await createVehicle();
    const changes = {
      registrationNumber: 'Updated-1',
      type: 'Truck',
      maxWeightKg: 2147483647,
      maxVolumeM3: 0.125,
      status: 'available',
    };
    await api()
      .patch(vehiclePath(vehicle.id))
      .send(changes)
      .expect(200, { ...vehicle, ...changes });
    await api()
      .patch(vehiclePath(vehicle.id))
      .send({ maxWeightKg: 0, maxVolumeM3: 0 })
      .expect(200, { ...vehicle, ...changes, maxWeightKg: 0, maxVolumeM3: 0 });
    await api()
      .get(vehiclePath(vehicle.id))
      .expect(200, { ...vehicle, ...changes, maxWeightKg: 0, maxVolumeM3: 0 });
    const zero = await createVehicle({ maxWeightKg: 0, maxVolumeM3: 0 });
    expect(zero.maxVolumeM3).toBe(0);
  });

  it('retains independent concurrent partial updates', async () => {
    const vehicle = await createVehicle();
    await Promise.all([
      api().patch(vehiclePath(vehicle.id)).send({ type: 'Truck' }).expect(200),
      api()
        .patch(vehiclePath(vehicle.id))
        .send({ maxVolumeM3: 10.25 })
        .expect(200),
    ]);
    await api()
      .get(vehiclePath(vehicle.id))
      .expect(200, { ...vehicle, type: 'Truck', maxVolumeM3: 10.25 });
  });

  it('rejects invalid creation and PATCH inputs without writes', async () => {
    const vehicle = await createVehicle();
    const repository = source.getRepository(VehicleEntity);
    const before = await repository.count();
    const invalid = [
      { registrationNumber: '' },
      { registrationNumber: '  ' },
      { type: '\u0000' },
      { type: 42 },
      { maxWeightKg: -1 },
      { maxWeightKg: 0.5 },
      { maxWeightKg: 2147483648 },
      { maxWeightKg: '12' },
      { maxVolumeM3: -0.1 },
      { maxVolumeM3: '12.5' },
      { status: 'busy' },
      { code: 'ТС-9000' },
      { id: randomUUID() },
      { archivedAt: null },
      ...[
        'registrationNumber',
        'type',
        'maxWeightKg',
        'maxVolumeM3',
        'status',
      ].map((field) => ({ [field]: null })),
    ];
    for (const changes of invalid) {
      await api()
        .post('/api/vehicles')
        .send({
          ...vehicleInput,
          registrationNumber: `invalid-${++sequence}`,
          ...changes,
        })
        .expect(400);
      await api().patch(vehiclePath(vehicle.id)).send(changes).expect(400);
    }
    for (const field of Object.keys(vehicleInput)) {
      const body: Record<string, unknown> = { ...vehicleInput };
      delete body[field];
      await api().post('/api/vehicles').send(body).expect(400);
    }
    await api().patch(vehiclePath(vehicle.id)).send({}).expect(400);
    await api()
      .post('/api/vehicles')
      .set('Content-Type', 'application/json')
      .send('{"maxVolumeM3":1e999}')
      .expect(400);
    expect(await repository.count()).toBe(before);
    await api().get(vehiclePath(vehicle.id)).expect(200, vehicle);
  });

  it('returns 400 for malformed identifiers and 404 for absent or archived records', async () => {
    const vehicle = await createVehicle();
    await source
      .getRepository(VehicleEntity)
      .update(vehicle.id, { archivedAt: new Date() });
    for (const id of [vehicle.id, randomUUID()]) {
      await api().get(vehiclePath(id)).expect(404);
      await api().patch(vehiclePath(id)).send({ type: 'Truck' }).expect(404);
    }
    await api().get(vehiclePath('invalid')).expect(400);
    await api()
      .patch(vehiclePath('invalid'))
      .send({ type: 'Truck' })
      .expect(400);
    await api()
      .get('/api/vehicles')
      .query({ search: vehicle.code })
      .expect(200, { items: [], total: 0, page: 1, limit: 20 });
  });

  it('enforces case-insensitive registration uniqueness on create, update and concurrent writes', async () => {
    const first = await createVehicle({ registrationNumber: 'Case-ABC' });
    const second = await createVehicle();
    const duplicate = await api()
      .post('/api/vehicles')
      .send({ ...vehicleInput, registrationNumber: 'case-abc' })
      .expect(409);
    expect(duplicate.body).toEqual({
      code: 'BUSINESS_CONFLICT',
      message: 'The request conflicts with the current resource state.',
    });
    await api()
      .patch(vehiclePath(second.id))
      .send({ registrationNumber: 'CASE-ABC', type: 'Changed' })
      .expect(409);
    await api().get(vehiclePath(second.id)).expect(200, second);
    await api()
      .patch(vehiclePath(first.id))
      .send({ registrationNumber: 'CASE-ABC' })
      .expect(200);
    const results = await Promise.all(
      ['Race-ABC', 'race-abc'].map((registrationNumber) =>
        api()
          .post('/api/vehicles')
          .send({ ...vehicleInput, registrationNumber }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const updates = await Promise.all(
      [first, second].map((vehicle, i) =>
        api()
          .patch(vehiclePath(vehicle.id))
          .send({
            registrationNumber: i === 0 ? 'Update-Race' : 'update-race',
          }),
      ),
    );
    expect(updates.map((result) => result.status).sort()).toEqual([200, 409]);
    const archived = await createVehicle({
      registrationNumber: 'Archive-Reuse',
    });
    await api()
      .post('/api/vehicles')
      .send({ ...vehicleInput, registrationNumber: 'archive-reuse' })
      .expect(409);
    await source
      .getRepository(VehicleEntity)
      .update(archived.id, { archivedAt: new Date() });
    await createVehicle({ registrationNumber: 'archive-reuse' });
  });

  it('enforces nonnegative capacities for direct database writes', async () => {
    const vehicle = await createVehicle();
    for (const changes of [{ maxWeightKg: -1 }, { maxVolumeM3: -0.5 }])
      await expect(
        source.getRepository(VehicleEntity).update(vehicle.id, changes),
      ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });
  it('reflects edits and status changes to an assigned vehicle in trip details', async () => {
    const driver = await source.getRepository(DriverEntity).save({
      firstName: 'Ivan',
      lastName: 'Petrov',
      phone: '123',
      status: 'available',
    });
    const vehicle = await createVehicle({ status: 'available' });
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
      type: 'Updated truck',
      maxWeightKg: 0,
      status: 'unavailable',
    };
    await api()
      .patch(vehiclePath(vehicle.id))
      .send(changes)
      .expect(200, { ...vehicle, ...changes });
    const details = await api()
      .get(`/api/trips/${(trip.body as { id: string }).id}`)
      .expect(200);
    expect(details.body).toMatchObject({
      status: 'assigned',
      vehicle: { ...vehicle, ...changes },
    });
    const tripId = (trip.body as { id: string }).id;
    for (const status of ['created', 'intransit', 'completed']) {
      await source.query('UPDATE trips SET status = $1 WHERE id = $2', [
        status,
        tripId,
      ]);
      const type = `Truck for ${status}`;
      await api().patch(vehiclePath(vehicle.id)).send({ type }).expect(200);
      const historical = await api().get(`/api/trips/${tripId}`).expect(200);
      expect(historical.body).toMatchObject({
        status,
        vehicle: { ...vehicle, ...changes, type },
      });
    }
  });
});
