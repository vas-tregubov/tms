import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { VehicleEntity } from './vehicle.entity';

@Injectable()
export class VehiclesRepository {
  constructor(private readonly source: DataSource) {}

  async findAll(options: ListQueryDto) {
    const query = this.source
      .getRepository(VehicleEntity)
      .createQueryBuilder('vehicle')
      .where('vehicle.archivedAt IS NULL');
    const search = options.search?.trim();
    if (search)
      query.andWhere(
        '(vehicle.code ILIKE :search OR vehicle.registrationNumber ILIKE :search OR vehicle.type ILIKE :search)',
        { search: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    const [items, total] = await query
      .orderBy('vehicle.registrationNumber', 'ASC')
      .addOrderBy('vehicle.id', 'ASC')
      .skip((options.page - 1) * options.limit)
      .take(options.limit)
      .getManyAndCount();
    return { items, total, page: options.page, limit: options.limit };
  }
}
