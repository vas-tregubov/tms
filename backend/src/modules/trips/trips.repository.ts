import { Injectable } from '@nestjs/common';
import {
  DataSource,
  type EntityManager,
  IsNull,
  type Repository,
} from 'typeorm';

import type { PaginationQueryDto } from '../../infrastructure/http/list-query.dto';
import { DriverEntity } from '../drivers/driver.entity';
import { RouteEntity } from '../routes/route.entity';
import { VehicleEntity } from '../vehicles/vehicle.entity';
import type { CreateTripDto } from './dto/create-trip.dto';
import type { ListTripsQueryDto } from './dto/list-trips-query.dto';
import type { UpdateTripDto } from './dto/update-trip.dto';
import { TripRouteEntity } from './trip-route.entity';
import { TripEntity, type TripStatus } from './trip.entity';

export class TripConflictError extends Error {
  constructor(
    readonly code:
      | 'ROUTE_ALREADY_ASSIGNED'
      | 'TRIP_STARTED'
      | 'INVALID_INTERVAL'
      | 'INVALID_STATUS_TRANSITION'
      | 'ROUTES_NOT_COMPLETED',
  ) {
    super(code);
  }
}

export class TripReferenceError extends Error {
  constructor(readonly resource: 'Route' | 'Driver' | 'Vehicle') {
    super(resource);
  }
}

@Injectable()
export class TripsRepository {
  constructor(private readonly source: DataSource) {}

  async findAll(options: ListTripsQueryDto) {
    const query = this.query(this.source.getRepository(TripEntity));
    if (options.dateFrom)
      query.andWhere(
        "trip.startsAt >= CAST(:dateFrom AS date)::timestamp AT TIME ZONE 'UTC'",
        { dateFrom: options.dateFrom },
      );
    if (options.dateTo)
      query.andWhere(
        "trip.startsAt < (CAST(:dateTo AS date) + 1)::timestamp AT TIME ZONE 'UTC'",
        { dateTo: options.dateTo },
      );
    if (options.status)
      query.andWhere('trip.status = :status', { status: options.status });
    const search = options.search?.trim();
    if (search)
      query.andWhere(
        "(trip.number ILIKE :search OR concat_ws(' ', driver.lastName, driver.firstName, driver.middleName) ILIKE :search OR concat_ws(' ', driver.firstName, driver.lastName) ILIKE :search OR vehicle.registrationNumber ILIKE :search)",
        { search: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    const [items, total] = await query
      .orderBy('trip.number', 'DESC')
      .addOrderBy('trip.id', 'ASC')
      .skip((options.page - 1) * options.limit)
      .take(options.limit)
      .getManyAndCount();
    if (items.length) {
      const counts = await this.source.query<
        { tripId: string; total: number }[]
      >(
        'SELECT trip_id AS "tripId", count(*)::int AS total FROM trip_routes WHERE trip_id = ANY($1::uuid[]) GROUP BY trip_id',
        [items.map((trip) => trip.id)],
      );
      const totals = new Map(
        counts.map((count) => [count.tripId, count.total]),
      );
      for (const trip of items) trip.routeCount = totals.get(trip.id) ?? 0;
    }
    return { items, total, page: options.page, limit: options.limit };
  }

  findById(id: string) {
    return this.details(this.source.getRepository(TripEntity), id).getOne();
  }

  create(
    input: CreateTripDto,
    context?: { id: string; manager: EntityManager },
  ): Promise<TripEntity> {
    return (context?.manager ?? this.source).transaction(async (manager) => {
      // Resource locks serialize competing bookings. Exclusion constraints also protect other writers.
      const driver = input.driverId
        ? await manager.getRepository(DriverEntity).findOne({
            where: { id: input.driverId, archivedAt: IsNull() },
            lock: { mode: 'pessimistic_write' },
          })
        : null;
      if (input.driverId && !driver) throw new TripReferenceError('Driver');
      const vehicle = input.vehicleId
        ? await manager.getRepository(VehicleEntity).findOne({
            where: { id: input.vehicleId, archivedAt: IsNull() },
            lock: { mode: 'pessimistic_write' },
          })
        : null;
      if (input.vehicleId && !vehicle) throw new TripReferenceError('Vehicle');
      const routes = await manager
        .getRepository(RouteEntity)
        .createQueryBuilder('route')
        .where('route.id IN (:...ids)', { ids: input.routeIds })
        .orderBy('route.id', 'ASC')
        .setLock('pessimistic_write', undefined, ['route'])
        .getMany();
      if (routes.length !== input.routeIds.length)
        throw new TripReferenceError('Route');
      if (routes.some((route) => route.status !== 'created'))
        throw new TripConflictError('ROUTE_ALREADY_ASSIGNED');
      const assigned = await manager
        .getRepository(TripRouteEntity)
        .createQueryBuilder('membership')
        .where('membership.routeId IN (:...ids)', { ids: input.routeIds })
        .getExists();
      if (assigned) throw new TripConflictError('ROUTE_ALREADY_ASSIGNED');
      const repository = manager.getRepository(TripEntity);
      const trip = await repository.save(
        repository.create({
          id: context?.id,
          driverId: input.driverId ?? null,
          vehicleId: input.vehicleId ?? null,
          status: input.driverId && input.vehicleId ? 'assigned' : 'created',
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          comment: input.comment ?? null,
        }),
      );
      await manager.getRepository(TripRouteEntity).insert(
        input.routeIds.map((id, index) => ({
          tripId: trip.id,
          routeId: id,
          position: index + 1,
        })),
      );
      await manager
        .getRepository(RouteEntity)
        .update(input.routeIds, { status: 'assigned' });
      await manager.query(
        "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, NULL, $2, 'System')",
        [trip.id, trip.status],
      );
      await manager.query(
        "INSERT INTO route_status_history (route_id, from_status, to_status, author) SELECT id, 'created', 'assigned', 'System' FROM unnest($1::uuid[]) AS id",
        [input.routeIds],
      );
      return this.details(repository, trip.id).getOneOrFail();
    });
  }

  update(id: string, input: UpdateTripDto) {
    return this.source.transaction(async (manager) => {
      const repository = manager.getRepository(TripEntity);
      const trip = await repository.findOne({
        where: { id, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return null;
      if (trip.status === 'intransit' || trip.status === 'completed')
        throw new TripConflictError('TRIP_STARTED');
      const startsAt = input.startsAt
        ? new Date(input.startsAt)
        : trip.startsAt;
      const endsAt = input.endsAt ? new Date(input.endsAt) : trip.endsAt;
      if (endsAt <= startsAt) throw new TripConflictError('INVALID_INTERVAL');
      const driverId =
        input.driverId === undefined ? trip.driverId : input.driverId;
      const vehicleId =
        input.vehicleId === undefined ? trip.vehicleId : input.vehicleId;
      if (input.driverId && input.driverId !== trip.driverId) {
        const driver = await manager.getRepository(DriverEntity).findOne({
          where: { id: input.driverId, archivedAt: IsNull() },
          lock: { mode: 'pessimistic_write' },
        });
        if (!driver) throw new TripReferenceError('Driver');
      }
      if (input.vehicleId && input.vehicleId !== trip.vehicleId) {
        const vehicle = await manager.getRepository(VehicleEntity).findOne({
          where: { id: input.vehicleId, archivedAt: IsNull() },
          lock: { mode: 'pessimistic_write' },
        });
        if (!vehicle) throw new TripReferenceError('Vehicle');
      }
      const oldRouteIds = (
        await manager.getRepository(TripRouteEntity).find({
          where: { tripId: id },
          order: { position: 'ASC' },
        })
      ).map(({ routeId }) => routeId);
      const routeIds = input.routeIds ?? oldRouteIds;
      if (input.routeIds) {
        const routes = await manager
          .getRepository(RouteEntity)
          .createQueryBuilder('route')
          .where('route.id IN (:...ids)', {
            ids: [...new Set([...oldRouteIds, ...routeIds])],
          })
          .orderBy('route.id', 'ASC')
          .setLock('pessimistic_write', undefined, ['route'])
          .getMany();
        if (routes.length !== new Set([...oldRouteIds, ...routeIds]).size)
          throw new TripReferenceError('Route');
        const old = new Set(oldRouteIds);
        const routeById = new Map(routes.map((route) => [route.id, route]));
        for (const routeId of routeIds) {
          const route = routeById.get(routeId)!;
          if (!old.has(routeId) && route.status !== 'created')
            throw new TripConflictError('ROUTE_ALREADY_ASSIGNED');
        }
        const removed = oldRouteIds.filter(
          (routeId) => !routeIds.includes(routeId),
        );
        if (
          removed.some(
            (routeId) => routeById.get(routeId)!.status !== 'assigned',
          )
        )
          throw new TripConflictError('TRIP_STARTED');
        await manager.getRepository(TripRouteEntity).delete({ tripId: id });
        await manager.getRepository(TripRouteEntity).insert(
          routeIds.map((routeId, position) => ({
            tripId: id,
            routeId,
            position: position + 1,
          })),
        );
        if (removed.length) {
          await manager
            .getRepository(RouteEntity)
            .update(removed, { status: 'created' });
          await manager.query(
            "INSERT INTO route_status_history (route_id, from_status, to_status, author) SELECT id, 'assigned', 'created', 'System' FROM unnest($1::uuid[]) AS id",
            [removed],
          );
        }
        const added = routeIds.filter((routeId) => !old.has(routeId));
        if (added.length) {
          await manager
            .getRepository(RouteEntity)
            .update(added, { status: 'assigned' });
          await manager.query(
            "INSERT INTO route_status_history (route_id, from_status, to_status, author) SELECT id, 'created', 'assigned', 'System' FROM unnest($1::uuid[]) AS id",
            [added],
          );
        }
      }
      const status = driverId && vehicleId ? 'assigned' : 'created';
      if (status !== trip.status) {
        await manager.query(
          "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, $2, $3, 'System')",
          [id, trip.status, status],
        );
        trip.status = status;
      }
      trip.driverId = driverId;
      trip.vehicleId = vehicleId;
      trip.startsAt = startsAt;
      trip.endsAt = endsAt;
      if (input.comment !== undefined) trip.comment = input.comment;
      await repository.save(trip);
      return this.details(repository, id).getOne();
    });
  }

  changeStatus(id: string, status: TripStatus) {
    return this.source.transaction(async (manager) => {
      const repository = manager.getRepository(TripEntity);
      const trip = await repository.findOne({
        where: { id, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return null;
      if (trip.status === status)
        return this.details(repository, id).getOneOrFail();
      if (
        !(
          (trip.status === 'assigned' && status === 'intransit') ||
          (trip.status === 'intransit' && status === 'completed')
        ) ||
        !trip.driverId ||
        !trip.vehicleId
      )
        throw new TripConflictError('INVALID_STATUS_TRANSITION');
      if (status === 'completed') {
        // Lock the current Routes so completion is checked against stable statuses.
        const routes = await manager
          .getRepository(RouteEntity)
          .createQueryBuilder('route')
          .innerJoin(
            TripRouteEntity,
            'membership',
            'membership.routeId = route.id',
          )
          .where('membership.tripId = :id', { id })
          .orderBy('route.id', 'ASC')
          .setLock('pessimistic_write', undefined, ['route'])
          .getMany();
        if (routes.some((route) => route.status !== 'completed'))
          throw new TripConflictError('ROUTES_NOT_COMPLETED');
      }
      const previous = trip.status;
      trip.status = status;
      await repository.save(trip);
      await manager.query(
        "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, $2, $3, 'System')",
        [id, previous, status],
      );
      return this.details(repository, id).getOneOrFail();
    });
  }

  async history(id: string, options: PaginationQueryDto) {
    if (
      !(await this.source
        .getRepository(TripEntity)
        .existsBy({ id, deletedAt: IsNull() }))
    )
      return null;
    const items = await this.source.query<
      {
        status: string;
        occurredAt: Date;
        author: string;
        comment: string | null;
      }[]
    >(
      'SELECT to_status AS status, occurred_at AS "occurredAt", author, comment FROM trip_status_history WHERE trip_id = $1 ORDER BY occurred_at ASC, id ASC LIMIT $2 OFFSET $3',
      [id, options.limit, (options.page - 1) * options.limit],
    );
    const [count] = await this.source.query<{ total: number }[]>(
      'SELECT count(*)::int AS total FROM trip_status_history WHERE trip_id = $1',
      [id],
    );
    return {
      items,
      total: count.total,
      page: options.page,
      limit: options.limit,
    };
  }

  private query(repository: Repository<TripEntity>) {
    return repository
      .createQueryBuilder('trip')
      .leftJoinAndSelect('trip.driver', 'driver')
      .leftJoinAndSelect('trip.vehicle', 'vehicle')
      .where('trip.deletedAt IS NULL');
  }

  private details(repository: Repository<TripEntity>, id: string) {
    return this.query(repository)
      .leftJoinAndSelect('trip.memberships', 'membership')
      .leftJoinAndSelect('membership.route', 'route')
      .leftJoinAndSelect('route.startPoint', 'startPoint')
      .leftJoinAndSelect('startPoint.distributionCenter', 'startDc')
      .leftJoinAndSelect('startPoint.logisticsPoint', 'startLp')
      .leftJoinAndSelect('route.endPoint', 'endPoint')
      .leftJoinAndSelect('endPoint.distributionCenter', 'endDc')
      .leftJoinAndSelect('endPoint.logisticsPoint', 'endLp')
      .andWhere('trip.id = :id', { id })
      .orderBy('membership.position', 'ASC');
  }
}
