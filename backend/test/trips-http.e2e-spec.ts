import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { UpdateDirectoryModel1799107200000 } from '../src/infrastructure/database/migrations/1799107200000-UpdateDirectoryModel';
import { createDatabaseOptions } from '../src/infrastructure/database/database.config';
import { CreateRoutePersistence1795824000000 } from '../src/infrastructure/database/migrations/1795824000000-CreateRoutePersistence';
import { UnifyRoutePoints1796428800000 } from '../src/infrastructure/database/migrations/1796428800000-UnifyRoutePoints';
import { CreateTripDirectories1796860800000 } from '../src/infrastructure/database/migrations/1796860800000-CreateTripDirectories';
import { CreateTrips1796860801000 } from '../src/infrastructure/database/migrations/1796860801000-CreateTrips';
import { SimplifyTripRouteAssignments1798761600000 } from '../src/infrastructure/database/migrations/1798761600000-SimplifyTripRouteAssignments';
import { RemoveDriverPhoneUniqueness1798848000000 } from '../src/infrastructure/database/migrations/1798848000000-RemoveDriverPhoneUniqueness';
import { CreateStatusHistory1798934400000 } from '../src/infrastructure/database/migrations/1798934400000-CreateStatusHistory';
import { EnsureStatusHistoryChecks1799020800000 } from '../src/infrastructure/database/migrations/1799020800000-EnsureStatusHistoryChecks';
import { DistributionCentersRepository } from '../src/modules/distribution-centers/distribution-centers.repository';
import { DriverEntity } from '../src/modules/drivers/driver.entity';
import { RouteEntity } from '../src/modules/routes/route.entity';
import type { CreateTripDto } from '../src/modules/trips/dto/create-trip.dto';
import { TripRouteEntity } from '../src/modules/trips/trip-route.entity';
import { TripEntity } from '../src/modules/trips/trip.entity';
import type { TripsService } from '../src/modules/trips/trips.service';
import { VehicleEntity } from '../src/modules/vehicles/vehicle.entity';

type TripResponse = Awaited<ReturnType<TripsService['findById']>>;

describe('Trips HTTP API (PostgreSQL)', () => {
  const schema = `trips_http_${randomUUID().replaceAll('-', '')}`;
  let source: DataSource;
  let app: INestApplication<App>;
  let driver: DriverEntity, otherDriver: DriverEntity;
  let vehicle: VehicleEntity, otherVehicle: VehicleEntity;
  let pointId: string;
  let ids: string[];

  beforeAll(async () => {
    const options = createDatabaseOptions();
    if (options.type !== 'postgres' || options.database !== 'tms_test')
      throw new Error('Trip tests require tms_test');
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
    await source.query(`TRUNCATE "${schema}".trip_status_history, "${schema}".route_status_history,
      "${schema}".trip_routes, "${schema}".trips,
      "${schema}".routes, "${schema}".drivers,
      "${schema}".vehicles, "${schema}".distribution_centers, "${schema}".logistics_points, "${schema}".points`);
    [driver, otherDriver] = await source.getRepository(DriverEntity).save([
      {
        status: 'available',
        firstName: 'Иван',
        lastName: 'Петров',
        phone: '+70000000001',
      },
      {
        status: 'available',
        firstName: 'Пётр',
        lastName: 'Иванов',
        phone: '+70000000002',
      },
    ]);
    [vehicle, otherVehicle] = await source.getRepository(VehicleEntity).save([
      {
        registrationNumber: 'TEST-1',
        type: 'Van',
        maxWeightKg: 1000,
        maxVolumeM3: 12.5,
        status: 'available',
      },
      {
        registrationNumber: 'TEST-2',
        type: 'Van',
        maxWeightKg: 1000,
        maxVolumeM3: 12.5,
        status: 'available',
      },
    ]);
    pointId = (
      await new DistributionCentersRepository(source).create({
        city: 'Test city',
        status: 'available',
        name: 'Original depot',
        address: 'Address',
      })
    ).id;
    ids = await Promise.all(
      Array.from({ length: 4 }, async () => {
        const response = await request(app.getHttpServer())
          .post('/api/routes')
          .send({
            date: '2026-12-10',
            startPoint: { type: 'distribution-center', id: pointId },
            endPoint: { type: 'distribution-center', id: pointId },
            startTime: '09:00',
            endTime: '10:00',
            comment: 'Route note',
          })
          .expect(201);
        return (response.body as { id: string }).id;
      }),
    );
  });

  const payload = (changes: Partial<CreateTripDto> = {}): CreateTripDto => ({
    startsAt: '2026-12-10T22:00:00Z',
    endsAt: '2026-12-12T06:00:00Z',
    driverId: driver.id,
    vehicleId: vehicle.id,
    routeIds: [ids[1], ids[0]],
    comment: 'Trip note',
    ...changes,
  });
  const create = async (changes: Partial<CreateTripDto> = {}) =>
    (
      await request(app.getHttpServer())
        .post('/api/trips')
        .send(payload(changes))
        .expect(201)
    ).body as TripResponse;

  it('creates a multiday Trip with ordered Route relationships and persists across reconnect', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload())
      .expect(201);
    const trip = response.body as TripResponse;
    expect(response.headers.location).toBe(`/api/trips/${trip.id}`);
    expect(trip.number).toMatch(/^TR-\d{6,}$/);
    expect(trip).toMatchObject({
      number: trip.number,
      status: 'assigned',
      startsAt: '2026-12-10T22:00:00.000Z',
      endsAt: '2026-12-12T06:00:00.000Z',
    });
    expect(trip.routes.map((route) => route.id)).toEqual([ids[1], ids[0]]);
    expect(trip.routes.every((route) => route.status === 'assigned')).toBe(
      true,
    );
    expect(Object.keys(trip.driver).sort()).toEqual([
      'code',
      'firstName',
      'id',
      'lastName',
      'middleName',
      'phone',
      'status',
    ]);
    expect(trip.vehicle.maxVolumeM3).toBe(12.5);
    await source.destroy();
    await source.initialize();
    expect(
      (
        await request(app.getHttpServer())
          .get(`/api/trips/${trip.id}`)
          .expect(200)
      ).body,
    ).toEqual(trip);
    const memberships = await source
      .getRepository(TripRouteEntity)
      .find({ where: { tripId: trip.id }, order: { position: 'ASC' } });
    expect(memberships.map((membership) => membership.routeId)).toEqual([
      ids[1],
      ids[0],
    ]);
    expect(memberships.map(({ position }) => position)).toEqual([1, 2]);
    const tripHistory = await request(app.getHttpServer())
      .get(`/api/trips/${trip.id}/status-history`)
      .expect(200);
    expect(tripHistory.body).toMatchObject({
      total: 1,
      items: [{ status: 'assigned', author: 'System' }],
    });
    const routeHistory = await request(app.getHttpServer())
      .get(`/api/routes/${ids[0]}/status-history`)
      .expect(200);
    expect(routeHistory.body).toMatchObject({
      total: 1,
      items: [{ status: 'assigned', author: 'System' }],
    });
  });

  it('reads real directories with pagination, search, deterministic ordering and no archived records', async () => {
    await source
      .getRepository(DriverEntity)
      .update(otherDriver.id, { archivedAt: new Date() });
    const drivers = await request(app.getHttpServer())
      .get('/api/drivers?search=Петров&limit=1')
      .expect(200);
    expect(drivers.body).toMatchObject({
      total: 1,
      items: [{ id: driver.id, middleName: null }],
    });
    expect((drivers.body as { items: unknown[] }).items[0]).not.toHaveProperty(
      'archivedAt',
    );
    const vehicles = await request(app.getHttpServer())
      .get('/api/vehicles?search=TEST-2')
      .expect(200);
    expect(
      (vehicles.body as { items: { id: string }[] }).items.map(
        (item) => item.id,
      ),
    ).toEqual([otherVehicle.id]);
    await request(app.getHttpServer())
      .get('/api/drivers?limit=101')
      .expect(400);
  });

  it('exposes public codes and unavailable records without changing assignment rules', async () => {
    await source
      .getRepository(DriverEntity)
      .update(driver.id, { status: 'unavailable' });
    await source
      .getRepository(VehicleEntity)
      .update(vehicle.id, { status: 'unavailable' });
    const drivers = await request(app.getHttpServer())
      .get(`/api/drivers?search=${encodeURIComponent(driver.code)}`)
      .expect(200);
    expect(drivers.body).toMatchObject({
      total: 1,
      items: [{ id: driver.id, code: driver.code, status: 'unavailable' }],
    });
    const vehicles = await request(app.getHttpServer())
      .get(`/api/vehicles?search=${encodeURIComponent(vehicle.code)}`)
      .expect(200);
    expect(vehicles.body).toMatchObject({
      total: 1,
      items: [{ id: vehicle.id, code: vehicle.code, status: 'unavailable' }],
    });
    const trip = await create({});
    expect(trip.driver).toMatchObject({
      code: driver.code,
      status: 'unavailable',
    });
    expect(trip.vehicle).toMatchObject({
      code: vehicle.code,
      status: 'unavailable',
    });
    await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({ comment: 'Existing assignment retained' })
      .expect(200);
  });

  it('allows different Drivers to share a company phone number', async () => {
    await source.getRepository(DriverEntity).save({
      status: 'available',
      firstName: 'Анна',
      lastName: 'Сидорова',
      phone: driver.phone,
    });
    expect(
      await source.getRepository(DriverEntity).countBy({ phone: driver.phone }),
    ).toBe(2);
  });

  it('filters by the UTC start date, paginates on the server and searches Driver/Vehicle fields', async () => {
    const trip = await create({
      startsAt: '2026-12-11T00:30:00Z',
      endsAt: '2026-12-12T03:00:00Z',
    });
    const included = await request(app.getHttpServer())
      .get(
        '/api/trips?dateFrom=2026-12-11&dateTo=2026-12-11&search=Петров&limit=1',
      )
      .expect(200);
    expect(included.body).toMatchObject({
      total: 1,
      page: 1,
      limit: 1,
      items: [{ id: trip.id, routeCount: 2 }],
    });
    const excluded = await request(app.getHttpServer())
      .get('/api/trips?dateTo=2026-12-10')
      .expect(200);
    expect((excluded.body as { total: number }).total).toBe(0);
    const secondPage = await request(app.getHttpServer())
      .get('/api/trips?page=2&limit=1')
      .expect(200);
    expect(secondPage.body).toMatchObject({ total: 1, items: [] });
    const registration = await request(app.getHttpServer())
      .get('/api/trips?search=TEST-1')
      .expect(200);
    expect((registration.body as { total: number }).total).toBe(1);
    const literalWildcard = await request(app.getHttpServer())
      .get('/api/trips?search=%25')
      .expect(200);
    expect((literalWildcard.body as { total: number }).total).toBe(0);
    await request(app.getHttpServer())
      .get('/api/trips?dateFrom=2026-12-12&dateTo=2026-12-10')
      .expect(400);
  });

  it.each([
    { startsAt: '2026-12-10T09:00:00' },
    { endsAt: '2026-12-10T18:00:00Z' },
    { endsAt: '2026-12-10T19:00:00Z' },
    { routeIds: [] },
    { driverId: 'driver-001' },
    { id: randomUUID() },
    { number: 'forged' },
    { status: 'completed' },
  ])('rejects invalid input without writes: %j', async (changes) => {
    await request(app.getHttpServer())
      .post('/api/trips')
      .send({ ...payload(), ...changes })
      .expect(400);
    expect(await source.getRepository(TripEntity).count()).toBe(0);
    expect(await source.getRepository(TripRouteEntity).count()).toBe(0);
    expect(
      (await source.getRepository(RouteEntity).find()).every(
        (route) => route.status === 'created',
      ),
    ).toBe(true);
  });

  it('rejects duplicate Routes and missing references with the shared error contract', async () => {
    await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload({ routeIds: [ids[0], ids[0]] }))
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload({ routeIds: [randomUUID()] }))
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload({ driverId: randomUUID() }))
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload({ vehicleId: randomUUID() }))
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/trips/${randomUUID()}`)
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/api/trips/${randomUUID()}`)
      .send({ comment: null })
      .expect(404);
  });

  it('allows only one concurrent Route claim and rolls back the losing Trip', async () => {
    const responses = await Promise.all([
      request(app.getHttpServer())
        .post('/api/trips')
        .send(payload({ routeIds: [ids[0]] })),
      request(app.getHttpServer())
        .post('/api/trips')
        .send(
          payload({
            routeIds: [ids[0]],
            driverId: otherDriver.id,
            vehicleId: otherVehicle.id,
          }),
        ),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    expect(
      (
        responses.find((response) => response.status === 409)!.body as {
          code: string;
        }
      ).code,
    ).toBe('ROUTE_ALREADY_ASSIGNED');
    expect(await source.getRepository(TripEntity).count()).toBe(1);
    expect(await source.getRepository(TripRouteEntity).count()).toBe(1);
  });

  it.each(['driver', 'vehicle'] as const)(
    'rejects overlapping %s bookings atomically',
    async (resource) => {
      await create({ routeIds: [ids[0]] });
      const conflicting = payload({
        routeIds: [ids[1]],
        ...(resource === 'driver'
          ? { vehicleId: otherVehicle.id }
          : { driverId: otherDriver.id }),
      });
      const response = await request(app.getHttpServer())
        .post('/api/trips')
        .send(conflicting)
        .expect(409);
      expect((response.body as { code: string }).code).toBe(
        resource === 'driver' ? 'DRIVER_BUSY' : 'VEHICLE_BUSY',
      );
      expect(await source.getRepository(TripEntity).count()).toBe(1);
      expect(
        (
          await source
            .getRepository(RouteEntity)
            .findOneByOrFail({ id: ids[1] })
        ).status,
      ).toBe('created');
    },
  );

  it('permits adjacent intervals but retains reservations for completed Trips', async () => {
    const first = await create({ routeIds: [ids[0]] });
    await create({
      routeIds: [ids[1]],
      startsAt: first.endsAt,
      endsAt: '2026-12-12T10:00:00Z',
    });
    await source
      .getRepository(TripEntity)
      .update(first.id, { status: 'completed' });
    await request(app.getHttpServer())
      .post('/api/trips')
      .send(payload({ routeIds: [ids[2]] }))
      .expect(409);
    await request(app.getHttpServer())
      .patch(`/api/trips/${first.id}`)
      .send({ comment: 'Denied' })
      .expect(409);
  });

  it('projects current Route facts when Route data and Trip comments change', async () => {
    const trip = await create();
    const before = await source
      .getRepository(TripRouteEntity)
      .find({ where: { tripId: trip.id }, order: { position: 'ASC' } });
    await source.query(
      'UPDATE distribution_centers SET name = $1 WHERE id = $2',
      ['Renamed depot', pointId],
    );
    await source.getRepository(RouteEntity).update(ids[0], {
      comment: 'Changed source',
      date: '2026-12-20',
      startTime: '12:00',
    });
    const changed = await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({ comment: null })
      .expect(200);
    expect((changed.body as TripResponse).comment).toBeNull();
    expect(
      (changed.body as TripResponse).routes.find(
        (route) => route.id === ids[0],
      ),
    ).toMatchObject({
      date: '2026-12-20',
      startPoint: { name: 'Renamed depot' },
      startTime: '12:00',
      comment: 'Changed source',
    });
    expect(
      await source
        .getRepository(TripRouteEntity)
        .find({ where: { tripId: trip.id }, order: { position: 'ASC' } }),
    ).toEqual(before);
  });

  it('updates schedule, resources and ordered route composition before execution', async () => {
    const trip = await create();
    const updated = await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({
        startsAt: '2026-12-11T00:00:00Z',
        endsAt: '2026-12-12T08:00:00Z',
        routeIds: [ids[3], ids[2]],
        driverId: otherDriver.id,
        vehicleId: otherVehicle.id,
        comment: 'Updated before execution',
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      startsAt: '2026-12-11T00:00:00.000Z',
      endsAt: '2026-12-12T08:00:00.000Z',
      driver: { id: otherDriver.id },
      vehicle: { id: otherVehicle.id },
      comment: 'Updated before execution',
    });
    expect(
      (updated.body as TripResponse).routes.map((route) => route.id),
    ).toEqual([ids[3], ids[2]]);
    expect(
      await source
        .getRepository(RouteEntity)
        .createQueryBuilder('route')
        .select('route.status', 'status')
        .where('route.id IN (:...ids)', { ids: [ids[0], ids[1]] })
        .getRawMany<{ status: string }>()
        .then((routes) => routes.map((route) => route.status)),
    ).toEqual(['created', 'created']);
    expect(
      await source
        .getRepository(RouteEntity)
        .createQueryBuilder('route')
        .select('route.status', 'status')
        .where('route.id IN (:...ids)', { ids: [ids[2], ids[3]] })
        .getRawMany<{ status: string }>()
        .then((routes) => routes.map((route) => route.status)),
    ).toEqual(['assigned', 'assigned']);
    const releasedHistory = await request(app.getHttpServer())
      .get(`/api/routes/${ids[0]}/status-history`)
      .expect(200);
    expect(releasedHistory.body).toMatchObject({
      total: 2,
      items: [
        { status: 'assigned', author: 'System' },
        { status: 'created', author: 'System' },
      ],
    });
    await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({ status: 'completed' })
      .expect(400);
    const unchanged = (
      await request(app.getHttpServer())
        .get(`/api/trips/${trip.id}`)
        .expect(200)
    ).body as TripResponse;
    expect(unchanged).toMatchObject(updated.body as TripResponse);
  });
});
