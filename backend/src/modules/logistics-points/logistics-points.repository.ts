
import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, type EntityManager } from 'typeorm';

import type { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import type { DirectoryStatus } from '../../shared/domain/directory-status';
import { PointEntity } from '../points/point.entity';
import { RouteEntity } from '../routes/route.entity';
import { LogisticsPointEntity } from './logistics-point.entity';

type LogisticsPointChanges = Partial<
  Pick<
    LogisticsPointEntity,
    | 'name'
    | 'city'
    | 'address'
    | 'schedule'
    | 'status'
    | 'latitude'
    | 'longitude'
  >
>;

export class LogisticsPointRenameConflict extends Error {}

@Injectable()
export class LogisticsPointsRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(
    input: {
      name: string;
      city: string;
      address: string;
      latitude?: number | null;
      longitude?: number | null;
      schedule: string;
      status: DirectoryStatus;
    },
    context?: { id: string; manager: EntityManager },
  ): Promise<LogisticsPointEntity> {
    if (typeof input.city !== 'string' || !input.city.trim()) {
      throw new TypeError('City must be a nonblank string.');
    }
    const city = input.city.trim();

    return (context?.manager ?? this.dataSource).transaction(
      async (manager) => {
        const point = await manager.getRepository(PointEntity).save({
          id: context?.id,
          type: 'logistics-point',
        });
        return manager.getRepository(LogisticsPointEntity).save({
          id: point.id,
          name: input.name,
          city,
          address: input.address,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          schedule: input.schedule,
          status: input.status,
        });
      },
    );
  }

  async findAll({ search, page, limit }: ListQueryDto) {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const query = manager
        .getRepository(LogisticsPointEntity)
        .createQueryBuilder('point')
        .where('point.archivedAt IS NULL');
      if (search?.trim()) {
        const pattern = `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`;
        query.andWhere(
          '(point.code ILIKE :pattern OR point.name ILIKE :pattern OR point.city ILIKE :pattern OR point.address ILIKE :pattern)',
          { pattern },
        );
      }
      const [items, total] = await query
        .orderBy('point.name', 'ASC')
        .addOrderBy('point.id', 'ASC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();
      return { items, total, page, limit };
    });
  }

  findById(id: string) {
    return this.dataSource
      .getRepository(LogisticsPointEntity)
      .findOneBy({ id, archivedAt: IsNull() });
  }

  update(id: string, changes: LogisticsPointChanges) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(LogisticsPointEntity);
      const point = await repository.findOne({
        where: { id, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!point) return null;
      if (changes.name !== undefined && changes.name !== point.name) {
        const referenced = await manager.getRepository(RouteEntity).existsBy([
          { startPointId: id, status: 'completed' },
          { endPointId: id, status: 'completed' },
        ]);
        if (referenced) throw new LogisticsPointRenameConflict();
        point.name = changes.name;
      }
      if (changes.city !== undefined) point.city = changes.city.trim();
      if (changes.address !== undefined) point.address = changes.address;
      if (changes.schedule !== undefined) point.schedule = changes.schedule;
      if (changes.status !== undefined) point.status = changes.status;
      if (changes.latitude !== undefined) point.latitude = changes.latitude;
      if (changes.longitude !== undefined) point.longitude = changes.longitude;
      return repository.save(point);
    });
  }
}
