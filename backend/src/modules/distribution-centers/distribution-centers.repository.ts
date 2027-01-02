import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull } from 'typeorm';

import type { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import type { DirectoryStatus } from '../../shared/domain/directory-status';
import { PointEntity } from '../points/point.entity';
import { RouteEntity } from '../routes/route.entity';
import { DistributionCenterEntity } from './distribution-center.entity';

type CenterChanges = Partial<
  Pick<
    DistributionCenterEntity,
    'name' | 'city' | 'address' | 'status' | 'latitude' | 'longitude'
  >
>;

export class DistributionCenterRenameConflict extends Error {}

@Injectable()
export class DistributionCentersRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(
    input: {
      name: string;
      city: string;
      address: string;
      status: DirectoryStatus;
      latitude?: number | null;
      longitude?: number | null;
    },
    context?: { id: string; manager: EntityManager },
  ): Promise<DistributionCenterEntity> {
    if (typeof input.city !== 'string' || !input.city.trim()) {
      throw new TypeError('City must be a nonblank string.');
    }
    const city = input.city.trim();
    return (context?.manager ?? this.dataSource).transaction(
      async (manager) => {
        const point = await manager.getRepository(PointEntity).save({
          id: context?.id,
          type: 'distribution-center',
        });
        return manager.getRepository(DistributionCenterEntity).save({
          id: point.id,
          name: input.name,
          city,
          address: input.address,
          status: input.status,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
        });
      },
    );
  }

  async findAll({ search, page, limit }: ListQueryDto) {
    const query = this.dataSource
      .getRepository(DistributionCenterEntity)
      .createQueryBuilder('center')
      .where('center.archivedAt IS NULL');
    if (search?.trim()) {
      const pattern = `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere(
        '(center.code ILIKE :pattern OR center.name ILIKE :pattern OR center.city ILIKE :pattern OR center.address ILIKE :pattern)',
        { pattern },
      );
    }
    const [items, total] = await query
      .orderBy('center.name', 'ASC')
      .addOrderBy('center.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  findById(id: string) {
    return this.dataSource
      .getRepository(DistributionCenterEntity)
      .findOneBy({ id, archivedAt: IsNull() });
  }

  update(id: string, changes: CenterChanges) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(DistributionCenterEntity);
      const center = await repository.findOne({
        where: { id, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!center) return null;
      if (changes.name !== undefined && changes.name !== center.name) {
        const referenced = await manager.getRepository(RouteEntity).existsBy([
          { startPointId: id, status: 'completed' },
          { endPointId: id, status: 'completed' },
        ]);
        if (referenced) throw new DistributionCenterRenameConflict();
        center.name = changes.name;
      }
      if (changes.city !== undefined) center.city = changes.city.trim();
      if (changes.address !== undefined) center.address = changes.address;
      if (changes.status !== undefined) center.status = changes.status;
      if (changes.latitude !== undefined) center.latitude = changes.latitude;
      if (changes.longitude !== undefined) center.longitude = changes.longitude;
      return repository.save(center);
    });
  }
}
