import { HttpStatus, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { QueryFailedError } from 'typeorm';

import { ApiException } from '../../infrastructure/http/api.exception';
import {
  paginationOffset,
  PaginationQueryDto,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import { CreateRouteDto } from './dto/create-route.dto';
import { ListRoutesQueryDto } from './dto/list-routes-query.dto';
import { UpdateRouteDto } from './dto/update-route.dto';
import type { RouteEntity } from './route.entity';
import {
  PointTypeMismatchError,
  RoutesRepository,
  RouteUpdateConflictError,
} from './routes.repository';

const pointSummary = (point: RouteEntity['startPoint']) => {
  const specialization =
    point.type === 'distribution-center'
      ? point.distributionCenter
      : point.logisticsPoint;
  if (!specialization)
    throw new Error('Route endpoint relation was not loaded');
  return { type: point.type, id: point.id, name: specialization.name };
};

const toRouteSummary = (route: RouteEntity) => ({
  id: route.id,
  number: route.number,
  date: route.date,
  startPoint: pointSummary(route.startPoint),
  endPoint: pointSummary(route.endPoint),
  startTime: route.startTime.slice(0, 5),
  endTime: route.endTime.slice(0, 5),
  status: route.status,
});

const toRouteResponse = (route: RouteEntity) => ({
  ...toRouteSummary(route),
  comment: route.comment,
});

@Injectable()
export class RoutesService {
  constructor(private readonly routes: RoutesRepository) {}

  async findAll(query: ListRoutesQueryDto) {
    if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo)
      throw new RequestValidationException([
        {
          field: 'dateTo',
          code: 'INVALID_RANGE',
          message: 'dateTo must not precede dateFrom.',
        },
      ]);
    if (!Number.isSafeInteger((query.page - 1) * query.limit))
      throw new RequestValidationException([
        {
          field: 'page',
          code: 'INVALID_VALUE',
          message: 'Pagination offset is too large.',
        },
      ]);
    const result = await this.routes.findAll(query);
    return { ...result, items: result.items.map(toRouteSummary) };
  }

  async findById(id: string) {
    const route = await this.routes.findById(id);
    if (!route) throw this.notFound();
    return toRouteResponse(route);
  }

  async history(id: string, query: PaginationQueryDto) {
    paginationOffset(query);
    const result = await this.routes.history(id, query);
    if (!result) throw this.notFound();
    return result;
  }

  async create(input: CreateRouteDto) {
    this.validateReferences(input);
    try {
      return toRouteResponse(await this.routes.create(input));
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, changes: UpdateRouteDto) {
    if (!Object.values(changes).some((value) => value !== undefined))
      throw new RequestValidationException([
        {
          field: '$',
          code: 'EMPTY_PATCH',
          message: 'At least one editable field is required.',
        },
      ]);
    this.validateReferences(changes);
    try {
      const route = await this.routes.update(id, changes);
      if (!route) throw this.notFound();
      return toRouteResponse(route);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private validateReferences(input: UpdateRouteDto): void {
    for (const field of ['startPoint', 'endPoint'] as const) {
      if (input[field] && !isUUID(input[field].id))
        throw new RequestValidationException([
          {
            field,
            code: 'INVALID_REFERENCE',
            message: 'The referenced point does not exist.',
          },
        ]);
    }
  }

  private notFound() {
    return new ApiException(HttpStatus.NOT_FOUND, {
      code: 'RESOURCE_NOT_FOUND',
      message: 'The requested resource was not found.',
    });
  }

  private rethrowWriteError(error: unknown): never {
    if (error instanceof PointTypeMismatchError)
      throw new ApiException(HttpStatus.BAD_REQUEST, {
        code: 'VALIDATION_ERROR',
        message: 'The referenced point type does not match its category.',
      });
    if (error instanceof RouteUpdateConflictError)
      throw new ApiException(HttpStatus.CONFLICT, {
        code: error.code,
        message:
          error.code === 'ROUTE_COMPLETED'
            ? 'A completed Route cannot be updated.'
            : 'This operation requires an approved business rule.',
      });
    if (error instanceof QueryFailedError) {
      const { code } = error.driverError as { code?: unknown };
      if (code === '23503')
        throw new ApiException(HttpStatus.BAD_REQUEST, {
          code: 'VALIDATION_ERROR',
          message: 'A referenced point does not exist.',
        });
      if (
        code === '23514' ||
        code === '23502' ||
        code === '22007' ||
        code === '22008'
      )
        throw new ApiException(HttpStatus.BAD_REQUEST, {
          code: 'VALIDATION_ERROR',
          message: 'The request contains invalid fields.',
        });
      if (code === '23505')
        throw new ApiException(HttpStatus.CONFLICT, {
          code: 'BUSINESS_CONFLICT',
          message: 'The request conflicts with the current resource state.',
        });
    }
    throw error;
  }
}
