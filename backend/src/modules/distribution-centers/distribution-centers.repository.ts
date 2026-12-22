import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { DirectoryStatus } from '../../shared/domain/directory-status';
import { PointEntity } from '../points/point.entity';
import { DistributionCenterEntity } from './distribution-center.entity';

@Injectable()
export class DistributionCentersRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(input: {
    name: string;
    city: string;
    address: string;
    status: DirectoryStatus;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<DistributionCenterEntity> {
    if (typeof input.city !== 'string' || !input.city.trim()) {
      throw new TypeError('City must be a nonblank string.');
    }
    const city = input.city.trim();
    return this.dataSource.transaction(async (manager) => {
      const point = await manager.getRepository(PointEntity).save({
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
    });
  }
}
