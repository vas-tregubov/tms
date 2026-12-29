import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type { DirectoryStatus } from '../../shared/domain/directory-status';
import { PointEntity } from '../points/point.entity';
import { LogisticsPointEntity } from './logistics-point.entity';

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
}
