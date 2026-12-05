import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { PointEntity } from '../points/point.entity';
import { LogisticsPointEntity } from './logistics-point.entity';

@Injectable()
export class LogisticsPointsRepository {
  constructor(private readonly dataSource: DataSource) {}

  create(input: {
    name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
    schedule: string;
    status: string;
  }): Promise<LogisticsPointEntity> {
    return this.dataSource.transaction(async (manager) => {
      const point = await manager.getRepository(PointEntity).save({
        type: 'logistics-point',
      });
      return manager.getRepository(LogisticsPointEntity).save({
        id: point.id,
        name: input.name,
        address: input.address,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        schedule: input.schedule,
        status: input.status,
      });
    });
  }
}
