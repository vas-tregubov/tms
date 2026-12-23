import { HttpStatus, Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import { ApiException } from '../../infrastructure/http/api.exception';
import {
  paginationOffset,
  PaginationQueryDto,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import type { RouteEntity } from '../routes/route.entity';
import type { ChangeTripStatusDto } from './dto/change-trip-status.dto';
import { CreateTripDto } from './dto/create-trip.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import type { TripEntity } from './trip.entity';
import {
  TripConflictError,
  TripReferenceError,
  TripsRepository,
} from './trips.repository';

const tripFields = (trip: TripEntity) => ({
  id: trip.id,
  number: trip.number,
  startsAt: trip.startsAt.toISOString(),
  endsAt: trip.endsAt.toISOString(),
  driver: trip.driver
    ? {
        id: trip.driver.id,
        firstName: trip.driver.firstName,
        lastName: trip.driver.lastName,
        middleName: trip.driver.middleName,
      }
    : null,
  vehicle: trip.vehicle
    ? {
        id: trip.vehicle.id,
        registrationNumber: trip.vehicle.registrationNumber,
      }
    : null,
  status: trip.status,
});

const summary = (trip: TripEntity) => ({
  ...tripFields(trip),
  routeCount: trip.routeCount ?? trip.memberships.length,
});

const pointSummary = (point: RouteEntity['startPoint']) => {
  const specialization =
    point.type === 'distribution-center'
      ? point.distributionCenter
      : point.logisticsPoint;
  if (!specialization)
    throw new Error('Route endpoint relation was not loaded');
  return { type: point.type, id: point.id, name: specialization.name };
};

const details = (trip: TripEntity) => {
  const result = tripFields(trip);
  return {
    ...result,
    routes: trip.memberships.map(({ route }) => ({
      id: route.id,
      number: route.number,
      date: route.date,
      startPoint: pointSummary(route.startPoint),
      endPoint: pointSummary(route.endPoint),
      startTime: route.startTime.slice(0, 5),
      endTime: route.endTime.slice(0, 5),
      status: route.status,
      comment: route.comment,
    })),
    driver: trip.driver
      ? {
          id: trip.driver.id,
          firstName: trip.driver.firstName,
          lastName: trip.driver.lastName,
          middleName: trip.driver.middleName,
          code: trip.driver.code,
          phone: trip.driver.phone,
          status: trip.driver.status,
        }
      : null,
    vehicle: trip.vehicle
      ? {
          id: trip.vehicle.id,
          registrationNumber: trip.vehicle.registrationNumber,
          code: trip.vehicle.code,
          type: trip.vehicle.type,
          maxWeightKg: trip.vehicle.maxWeightKg,
          maxVolumeM3: trip.vehicle.maxVolumeM3,
          status: trip.vehicle.status,
        }
      : null,
    comment: trip.comment,
  };
};

const notFound = () =>
  new ApiException(HttpStatus.NOT_FOUND, {
    code: 'RESOURCE_NOT_FOUND',
    message: 'The requested resource was not found.',
  });

@Injectable()
export class TripsService {
  constructor(private readonly trips: TripsRepository) {}

  async findAll(query: ListTripsQueryDto) {
    paginationOffset(query);
    if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo)
      throw new RequestValidationException([
        {
          field: 'dateTo',
          code: 'INVALID_RANGE',
          message: 'dateTo must not precede dateFrom.',
        },
      ]);
    const result = await this.trips.findAll(query);
    return { ...result, items: result.items.map(summary) };
  }

  async findById(id: string) {
    const trip = await this.trips.findById(id);
    if (!trip) throw notFound();
    return details(trip);
  }

  async create(input: CreateTripDto) {
    if (Date.parse(input.endsAt) <= Date.parse(input.startsAt))
      throw new RequestValidationException([
        {
          field: 'endsAt',
          code: 'INVALID_RANGE',
          message: 'endsAt must follow startsAt.',
        },
      ]);
    try {
      return details(await this.trips.create(input));
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(id: string, input: UpdateTripDto) {
    const supplied = Object.keys(input).filter(
      (key) => input[key as keyof UpdateTripDto] !== undefined,
    );
    if (!supplied.length)
      throw new RequestValidationException([
        {
          field: '$',
          code: 'EMPTY_PATCH',
          message: 'At least one editable field is required.',
        },
      ]);
    try {
      if (
        input.startsAt !== undefined &&
        input.endsAt !== undefined &&
        Date.parse(input.endsAt) <= Date.parse(input.startsAt)
      )
        throw new RequestValidationException([
          {
            field: 'endsAt',
            code: 'INVALID_RANGE',
            message: 'endsAt must follow startsAt.',
          },
        ]);
      const trip = await this.trips.update(id, input);
      if (!trip) throw notFound();
      return details(trip);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async changeStatus(id: string, input: ChangeTripStatusDto) {
    try {
      const trip = await this.trips.changeStatus(id, input.status);
      if (!trip) throw notFound();
      return details(trip);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async history(id: string, query: PaginationQueryDto) {
    paginationOffset(query);
    const result = await this.trips.history(id, query);
    if (!result) throw notFound();
    return result;
  }

  private rethrow(error: unknown): never {
    if (error instanceof TripReferenceError) {
      if (error.resource === 'Route') throw notFound();
      throw new ApiException(HttpStatus.BAD_REQUEST, {
        code: 'VALIDATION_ERROR',
        message: 'A referenced Driver or Vehicle does not exist.',
      });
    }
    if (error instanceof TripConflictError && error.code === 'INVALID_INTERVAL')
      throw new RequestValidationException([
        {
          field: 'endsAt',
          code: 'INVALID_RANGE',
          message: 'endsAt must follow startsAt.',
        },
      ]);
    if (error instanceof TripConflictError)
      throw new ApiException(HttpStatus.CONFLICT, {
        code: error.code,
        message:
          error.code === 'ROUTE_ALREADY_ASSIGNED'
            ? 'A selected Route is already assigned.'
            : error.code === 'TRIP_STARTED'
              ? 'This Trip can no longer be edited because execution has started.'
              : error.code === 'ROUTES_NOT_COMPLETED'
                ? 'All related Routes must be completed first.'
                : 'The requested Trip status transition is not allowed.',
      });
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as {
        code?: string;
        constraint?: string;
      };
      if (driver.code === '23P01')
        throw new ApiException(HttpStatus.CONFLICT, {
          code:
            driver.constraint === 'trips_driver_overlap'
              ? 'DRIVER_BUSY'
              : 'VEHICLE_BUSY',
          message: 'The Driver or Vehicle has an overlapping Trip.',
        });
      if (driver.code === '23505')
        throw new ApiException(HttpStatus.CONFLICT, {
          code:
            driver.constraint === 'trip_routes_route'
              ? 'ROUTE_ALREADY_ASSIGNED'
              : 'BUSINESS_CONFLICT',
          message: 'The request conflicts with persisted data.',
        });
      if (
        driver.code === '23503' ||
        driver.code === '23514' ||
        driver.code === '23502'
      )
        throw new ApiException(HttpStatus.BAD_REQUEST, {
          code: 'VALIDATION_ERROR',
          message: 'The request contains invalid references or fields.',
        });
    }
    throw error;
  }
}
