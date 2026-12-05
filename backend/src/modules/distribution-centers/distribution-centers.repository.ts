import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { PointEntity } from '../points/point.entity';
import { DistributionCenterEntity } from './distribution-center.entity';

@Injectable()
export class DistributionCentersRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(input: {
    name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
  }): Promise<DistributionCenterEntity> {
    return this.dataSource.transaction(async (manager) => {
      const point = await manager.getRepository(PointEntity).save({
        type: 'distribution-center',
      });
      return manager.getRepository(DistributionCenterEntity).save({
        id: point.id,
        name: input.name,
        address: input.address,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
      });
    });
  }
}
