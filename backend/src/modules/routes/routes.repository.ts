import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, type Repository } from 'typeorm';

import type { PaginationQueryDto } from '../../infrastructure/http/list-query.dto';
import { PointEntity, type PointType } from '../points/point.entity';
import { RouteEntity, type RouteStatus } from './route.entity';

export class PointTypeMismatchError extends Error {
  constructor() {
    super('Point type does not match the registry');
  }
}

export class RouteUpdateConflictError extends Error {
  constructor(readonly code: 'ROUTE_COMPLETED' | 'BUSINESS_RULE_NOT_APPROVED') {
    super(
      code === 'ROUTE_COMPLETED'
        ? 'Completed Routes cannot be updated'
        : 'Assigned and intransit Route update effects are not approved',
    );
  }
}

// Persistence inputs, not HTTP DTOs. Type must match the global point registry.
type PointReference = {
  type: PointType;
  id: string;
};

export type CreateRouteInput = {
  date: string;
  startPoint: PointReference;
  endPoint: PointReference;
  startTime: string;
  endTime: string;
  comment?: string | null;
};

export type UpdateRouteInput = Partial<CreateRouteInput>;

export type RouteListOptions = {
  page?: number;
  limit?: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: RouteStatus;
};

@Injectable()
export class RoutesRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(
    input: CreateRouteInput,
    context?: { id: string; manager: EntityManager },
  ): Promise<RouteEntity> {
    return (context?.manager ?? this.dataSource).transaction(
      async (manager) => {
        const repository = manager.getRepository(RouteEntity);
        const route = repository.create({
          id: context?.id,
          date: input.date,
          startTime: input.startTime,
          endTime: input.endTime,
          comment: input.comment ?? null,
        });
        await this.applyPoints(manager, route, input);
        const saved = await repository.save(route);
        return this.query(repository)
          .where('route.id = :id', { id: saved.id })
          .getOneOrFail();
      },
    );
  }

  findById(id: string): Promise<RouteEntity | null> {
    return this.query(this.dataSource.getRepository(RouteEntity))
      .where('route.id = :id', { id })
      .getOne();
  }

  async history(id: string, options: PaginationQueryDto) {
    if (!(await this.dataSource.getRepository(RouteEntity).existsBy({ id })))
      return null;
    const items = await this.dataSource.query<
      {
        status: RouteStatus;
        occurredAt: Date;
        author: string;
        comment: string | null;
      }[]
    >(
      'SELECT to_status AS status, occurred_at AS "occurredAt", author, comment FROM route_status_history WHERE route_id = $1 ORDER BY occurred_at ASC, id ASC LIMIT $2 OFFSET $3',
      [id, options.limit, (options.page - 1) * options.limit],
    );
    const [count] = await this.dataSource.query<{ total: number }[]>(
      'SELECT count(*)::int AS total FROM route_status_history WHERE route_id = $1',
      [id],
    );
    return {
      items,
      total: count.total,
      page: options.page,
      limit: options.limit,
    };
  }

  async findAll(options: RouteListOptions = {}) {
    const { page = 1, limit = 20, dateFrom, dateTo, status } = options;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger((page - 1) * limit)
    )
      throw new RangeError('Invalid Route pagination');
    if (dateFrom && dateTo && dateFrom > dateTo)
      throw new RangeError('dateFrom must not follow dateTo');
    const query = this.query(this.dataSource.getRepository(RouteEntity));
    if (dateFrom) query.andWhere('route.date >= :dateFrom', { dateFrom });
    if (dateTo) query.andWhere('route.date <= :dateTo', { dateTo });
    if (status) query.andWhere('route.status = :status', { status });
    const search = options.search?.trim();
    if (search) {
      // Search is a literal substring, not a caller-controlled LIKE pattern.
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere(
        '(route.number ILIKE :search OR startDc.name ILIKE :search OR startLp.name ILIKE :search OR endDc.name ILIKE :search OR endLp.name ILIKE :search)',
        { search: pattern },
      );
    }
    const [items, total] = await query
      .orderBy('route.number', 'DESC')
      .addOrderBy('route.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  update(id: string, changes: UpdateRouteInput): Promise<RouteEntity | null> {
    if (
      ![
        'date',
        'startPoint',
        'endPoint',
        'startTime',
        'endTime',
        'comment',
      ].some((field) => changes[field as keyof UpdateRouteInput] !== undefined)
    )
      throw new RangeError('Route update must contain editable fields');
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(RouteEntity);
      const route = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!route) return null;
      if (route.status === 'completed')
        throw new RouteUpdateConflictError('ROUTE_COMPLETED');
      // Assignment effects cannot be approved without the future Trip persistence.
      if (route.status !== 'created')
        throw new RouteUpdateConflictError('BUSINESS_RULE_NOT_APPROVED');
      if (changes.date !== undefined) route.date = changes.date;
      if (changes.startTime !== undefined) route.startTime = changes.startTime;
      if (changes.endTime !== undefined) route.endTime = changes.endTime;
      if (changes.comment !== undefined) route.comment = changes.comment;
      await this.applyPoints(manager, route, changes);
      await repository.save(route);
      return this.query(repository).where('route.id = :id', { id }).getOne();
    });
  }

  private query(repository: Repository<RouteEntity>) {
    return repository
      .createQueryBuilder('route')
      .leftJoinAndSelect('route.startPoint', 'startPoint')
      .leftJoinAndSelect('startPoint.distributionCenter', 'startDc')
      .leftJoinAndSelect('startPoint.logisticsPoint', 'startLp')
      .leftJoinAndSelect('route.endPoint', 'endPoint')
      .leftJoinAndSelect('endPoint.distributionCenter', 'endDc')
      .leftJoinAndSelect('endPoint.logisticsPoint', 'endLp');
  }

  private async applyPoints(
    manager: EntityManager,
    route: RouteEntity,
    input: UpdateRouteInput,
  ): Promise<void> {
    for (const endpoint of ['startPoint', 'endPoint'] as const) {
      const reference = input[endpoint];
      if (reference === undefined) continue;
      const point = await manager.getRepository(PointEntity).findOne({
        where: { id: reference.id },
        lock: { mode: 'pessimistic_read' },
      });
      // Missing IDs are rejected by the FK; an existing ID must match its category.
      if (point && point.type !== reference.type)
        throw new PointTypeMismatchError();
      route[endpoint === 'startPoint' ? 'startPointId' : 'endPointId'] =
        reference.id;
    }
  }
}
