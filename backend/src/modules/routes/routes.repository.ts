import { Injectable } from '@nestjs/common';
import { DataSource, type Repository } from 'typeorm';

import { RouteEntity, type RouteStatus } from './route.entity';

// Persistence inputs, not HTTP DTOs. References retain the directory discriminator.
type PointReference = {
  type: 'distribution-center' | 'logistics-point';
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

  create(input: CreateRouteInput): Promise<RouteEntity> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(RouteEntity);
      const route = repository.create({
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        comment: input.comment ?? null,
      });
      this.applyPoints(route, input);
      const saved = await repository.save(route);
      return this.query(repository)
        .where('route.id = :id', { id: saved.id })
        .getOneOrFail();
    });
  }

  findById(id: string): Promise<RouteEntity | null> {
    return this.query(this.dataSource.getRepository(RouteEntity))
      .where('route.id = :id', { id })
      .getOne();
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
        throw new Error('Completed Routes cannot be updated');
      // Assignment effects cannot be approved without the future Trip persistence.
      if (route.status !== 'created')
        throw new Error(
          'Assigned and intransit Route update effects are not approved',
        );
      if (changes.date !== undefined) route.date = changes.date;
      if (changes.startTime !== undefined) route.startTime = changes.startTime;
      if (changes.endTime !== undefined) route.endTime = changes.endTime;
      if (changes.comment !== undefined) route.comment = changes.comment;
      this.applyPoints(route, changes);
      await repository.save(route);
      return this.query(repository).where('route.id = :id', { id }).getOne();
    });
  }

  private query(repository: Repository<RouteEntity>) {
    return repository
      .createQueryBuilder('route')
      .leftJoinAndSelect('route.startDistributionCenter', 'startDc')
      .leftJoinAndSelect('route.startLogisticsPoint', 'startLp')
      .leftJoinAndSelect('route.endDistributionCenter', 'endDc')
      .leftJoinAndSelect('route.endLogisticsPoint', 'endLp');
  }

  private applyPoints(route: RouteEntity, input: UpdateRouteInput): void {
    if (input.startPoint !== undefined) {
      route.startDistributionCenterId =
        input.startPoint.type === 'distribution-center'
          ? input.startPoint.id
          : null;
      route.startLogisticsPointId =
        input.startPoint.type === 'logistics-point'
          ? input.startPoint.id
          : null;
    }
    if (input.endPoint !== undefined) {
      route.endDistributionCenterId =
        input.endPoint.type === 'distribution-center'
          ? input.endPoint.id
          : null;
      route.endLogisticsPointId =
        input.endPoint.type === 'logistics-point' ? input.endPoint.id : null;
    }
  }
}
