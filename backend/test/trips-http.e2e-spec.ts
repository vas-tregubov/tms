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
      "${schema}".trip_routes, "${schema}".trips, "${schema}".routes, "${schema}".drivers,
      "${schema}".vehicles, "${schema}".distribution_centers, "${schema}".logistics_points, "${schema}".points`);
    [driver, otherDriver] = await source.getRepository(DriverEntity).save([
      { firstName: 'Иван', lastName: 'Петров', phone: '+70000000001' },
      { firstName: 'Пётр', lastName: 'Иванов', phone: '+70000000002' },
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
    startsAt: '2026-12-10T22:00:00+03:00',
    endsAt: '2026-12-12T06:00:00+03:00',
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

  it('creates a multiday Trip with ordered snapshots, assigns Routes atomically and persists across reconnect', async () => {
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
      startsAt: '2026-12-10T19:00:00.000Z',
      endsAt: '2026-12-12T03:00:00.000Z',
    });
    expect(trip.routes.map((route) => route.id)).toEqual([ids[1], ids[0]]);
    expect(trip.routes.every((route) => route.status === 'assigned')).toBe(
      true,
    );
    expect(Object.keys(trip.driver).sort()).toEqual([
      'firstName',
      'id',
      'lastName',
      'middleName',
      'phone',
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
    expect(memberships[0].routeSnapshot.comment).toBe('Route note');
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

  it('filters by the Moscow start date, paginates on the server and searches Driver/Vehicle fields', async () => {
    const trip = await create({
      startsAt: '2026-12-10T23:30:00Z',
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

  it('allows only one concurrent claim for a Route and rolls back the losing Trip and history', async () => {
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
    expect(
      (
        await source.query<{ count: number }[]>(
          'SELECT count(*)::int AS count FROM trip_status_history',
        )
      )[0].count,
    ).toBe(1);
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

  it('preserves Route snapshots and assignment history when source facts and Trip comments change', async () => {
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
    expect((changed.body as TripResponse).routes).toEqual(trip.routes);
    expect(
      await source
        .getRepository(TripRouteEntity)
        .find({ where: { tripId: trip.id }, order: { position: 'ASC' } }),
    ).toEqual(before);
    await expect(
      source.getRepository(TripRouteEntity).update(before[0].id, {
        routeSnapshot: { ...before[0].routeSnapshot, number: 'forged' },
      }),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });

  it('preserves already released assignment rows during an approved comment PATCH', async () => {
    const trip = await create();
    const first = await source
      .getRepository(TripRouteEntity)
      .findOneByOrFail({ tripId: trip.id });
    const oldRoute = await source
      .getRepository(RouteEntity)
      .findOneByOrFail({ id: ids[2] });
    const historical = await source.getRepository(TripRouteEntity).save({
      tripId: trip.id,
      routeId: oldRoute.id,
      position: 1,
      routeSnapshot: {
        ...first.routeSnapshot,
        id: oldRoute.id,
        number: oldRoute.number,
      },
      assignedAt: new Date('2020-01-01T00:00:00Z'),
      assignedBy: 'System',
      releasedAt: new Date('2020-01-01T01:00:00Z'),
      releasedBy: 'System',
      releaseReason: 'Historical test record',
    });
    const response = await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({ comment: 'Updated' })
      .expect(200);
    expect(
      (response.body as TripResponse).routes.map((route) => route.id),
    ).toEqual(trip.routes.map((route) => route.id));
    expect(
      await source
        .getRepository(TripRouteEntity)
        .findOneByOrFail({ id: historical.id }),
    ).toEqual(historical);
    expect(
      await source.getRepository(TripRouteEntity).countBy({ tripId: trip.id }),
    ).toBe(3);
    await expect(
      source
        .getRepository(TripRouteEntity)
        .update(historical.id, { releaseReason: 'Overwritten' }),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });

  it('rejects unapproved PATCH fields without modifying comments or assignments', async () => {
    const trip = await create();
    for (const change of [
      { startsAt: '2026-12-11T00:00:00Z' },
      { routeIds: [ids[2]] },
      { driverId: otherDriver.id },
      { vehicleId: otherVehicle.id },
    ])
      await request(app.getHttpServer())
        .patch(`/api/trips/${trip.id}`)
        .send({ ...change, comment: 'Must not persist' })
        .expect(409);
    await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/trips/${trip.id}`)
      .send({ status: 'completed' })
      .expect(400);
    expect(
      (
        await request(app.getHttpServer())
          .get(`/api/trips/${trip.id}`)
          .expect(200)
      ).body,
    ).toEqual(trip);
  });

  it('reads only factual server history and makes it append-only', async () => {
    const trip = await create({ routeIds: [ids[0]] });
    const history = await request(app.getHttpServer())
      .get(`/api/trips/${trip.id}/status-history`)
      .expect(200);
    expect(history.body).toMatchObject({
      total: 1,
      items: [{ status: 'assigned', author: 'System' }],
    });
    await request(app.getHttpServer())
      .get(`/api/trips/${trip.id}/status-history?search=unexpected`)
      .expect(400);
    expect(
      Number.isFinite(
        Date.parse(
          (history.body as { items: { occurredAt: string }[] }).items[0]
            .occurredAt,
        ),
      ),
    ).toBe(true);
    const assignedHistory = await request(app.getHttpServer())
      .get(`/api/routes/${ids[0]}/status-history`)
      .expect(200);
    expect((assignedHistory.body as { total: number }).total).toBe(1);
    const emptyHistory = await request(app.getHttpServer())
      .get(`/api/routes/${ids[2]}/status-history`)
      .expect(200);
    expect((emptyHistory.body as { items: unknown[] }).items).toEqual([]);
    await expect(
      source.query('DELETE FROM trip_status_history WHERE trip_id = $1', [
        trip.id,
      ]),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
    await request(app.getHttpServer())
      .get(`/api/trips/${randomUUID()}/status-history`)
      .expect(404);
  });
});
