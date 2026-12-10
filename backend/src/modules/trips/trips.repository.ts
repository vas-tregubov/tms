import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, type Repository } from 'typeorm';

import type { PaginationQueryDto } from '../../infrastructure/http/list-query.dto';
import { DriverEntity } from '../drivers/driver.entity';
import { RouteEntity } from '../routes/route.entity';
import { VehicleEntity } from '../vehicles/vehicle.entity';
import type { CreateTripDto } from './dto/create-trip.dto';
import type { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { type RouteSnapshot, TripRouteEntity } from './trip-route.entity';
import { TripEntity } from './trip.entity';

export class TripConflictError extends Error {
  constructor(
    readonly code:
      | 'ROUTE_ALREADY_ASSIGNED'
      | 'TRIP_COMPLETED'
      | 'BUSINESS_RULE_NOT_APPROVED',
  ) {
    super(code);
  }
}

export class TripReferenceError extends Error {
  constructor(readonly resource: 'Route' | 'Driver' | 'Vehicle') {
    super(resource);
  }
}

const snapshot = (route: RouteEntity): RouteSnapshot => {
  const point = (value: RouteEntity['startPoint']) => {
    const record =
      value.type === 'distribution-center'
        ? value.distributionCenter
        : value.logisticsPoint;
    if (!record) throw new Error('Route point relation was not loaded');
    return { id: value.id, type: value.type, name: record.name };
  };
  return {
    id: route.id,
    number: route.number,
    date: route.date,
    startPoint: point(route.startPoint),
    endPoint: point(route.endPoint),
    startTime: route.startTime.slice(0, 5),
    endTime: route.endTime.slice(0, 5),
    comment: route.comment,
  };
};

@Injectable()
export class TripsRepository {
  constructor(private readonly source: DataSource) {}

  async findAll(options: ListTripsQueryDto) {
    const query = this.query(this.source.getRepository(TripEntity));
    if (options.dateFrom)
      query.andWhere(
        "trip.startsAt >= CAST(:dateFrom AS date)::timestamp AT TIME ZONE 'Europe/Moscow'",
        { dateFrom: options.dateFrom },
      );
    if (options.dateTo)
      query.andWhere(
        "trip.startsAt < (CAST(:dateTo AS date) + 1)::timestamp AT TIME ZONE 'Europe/Moscow'",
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
        'SELECT trip_id AS "tripId", count(*)::int AS total FROM trip_routes WHERE trip_id = ANY($1::uuid[]) AND released_at IS NULL GROUP BY trip_id',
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

  create(input: CreateTripDto): Promise<TripEntity> {
    return this.source.transaction(async (manager) => {
      // Resource locks serialize competing bookings. Exclusion constraints also protect other writers.
      const driver = await manager.getRepository(DriverEntity).findOne({
        where: { id: input.driverId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!driver) throw new TripReferenceError('Driver');
      const vehicle = await manager.getRepository(VehicleEntity).findOne({
        where: { id: input.vehicleId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new TripReferenceError('Vehicle');
      const routes = await manager
        .getRepository(RouteEntity)
        .createQueryBuilder('route')
        .leftJoinAndSelect('route.startPoint', 'startPoint')
        .leftJoinAndSelect('startPoint.distributionCenter', 'startDc')
        .leftJoinAndSelect('startPoint.logisticsPoint', 'startLp')
        .leftJoinAndSelect('route.endPoint', 'endPoint')
        .leftJoinAndSelect('endPoint.distributionCenter', 'endDc')
        .leftJoinAndSelect('endPoint.logisticsPoint', 'endLp')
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
        .andWhere('membership.releasedAt IS NULL')
        .getExists();
      if (assigned) throw new TripConflictError('ROUTE_ALREADY_ASSIGNED');
      const repository = manager.getRepository(TripEntity);
      const trip = await repository.save(
        repository.create({
          driverId: input.driverId,
          vehicleId: input.vehicleId,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          comment: input.comment ?? null,
        }),
      );
      const byId = new Map(routes.map((route) => [route.id, route]));
      await manager.getRepository(TripRouteEntity).insert(
        input.routeIds.map((id, index) => ({
          tripId: trip.id,
          routeId: id,
          position: index + 1,
          routeSnapshot: snapshot(byId.get(id)!),
          // No authenticated dispatcher exists yet; this identifies the automatic API operation.
          assignedBy: 'System',
        })),
      );
      await manager
        .getRepository(RouteEntity)
        .update(input.routeIds, { status: 'assigned' });
      await manager.query(
        "INSERT INTO trip_status_history (trip_id, from_status, to_status, author) VALUES ($1, NULL, 'assigned', 'System')",
        [trip.id],
      );
      await manager.query(
        "INSERT INTO route_status_history (route_id, from_status, to_status, author) SELECT id, 'created', 'assigned', 'System' FROM unnest($1::uuid[]) AS id",
        [input.routeIds],
      );
      return this.details(repository, trip.id).getOneOrFail();
    });
  }

  updateComment(
    id: string,
    comment: string | null | undefined,
    unapproved: boolean,
  ) {
    return this.source.transaction(async (manager) => {
      const repository = manager.getRepository(TripEntity);
      const trip = await repository.findOne({
        where: { id, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!trip) return null;
      if (trip.status === 'completed')
        throw new TripConflictError('TRIP_COMPLETED');
      if (unapproved) throw new TripConflictError('BUSINESS_RULE_NOT_APPROVED');
      trip.comment = comment ?? null;
      await repository.save(trip);
      return this.details(repository, id).getOne();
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
      .leftJoinAndSelect(
        'trip.memberships',
        'membership',
        'membership.releasedAt IS NULL',
      )
      .leftJoinAndSelect('membership.route', 'route')
      .andWhere('trip.id = :id', { id })
      .orderBy('membership.position', 'ASC');
  }
}
