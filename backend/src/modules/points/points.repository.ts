import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { PointEntity } from './point.entity';

@Injectable()
export class PointsRepository {
  constructor(private readonly source: DataSource) {}

  async findAll(options: ListQueryDto) {
    return this.source.transaction('REPEATABLE READ', async (manager) => {
      const query = manager
        .getRepository(PointEntity)
        .createQueryBuilder('point')
        .leftJoin('point.distributionCenter', 'center')
        .leftJoin('point.logisticsPoint', 'logistics')
        .where(
          '((point.type = :centerType AND center.id IS NOT NULL AND center.archivedAt IS NULL) OR (point.type = :logisticsType AND logistics.id IS NOT NULL AND logistics.archivedAt IS NULL))',
          {
            centerType: 'distribution-center',
            logisticsType: 'logistics-point',
          },
        );
      const search = options.search?.trim();
      if (search)
        query.andWhere('COALESCE(center.name, logistics.name) ILIKE :search', {
          search: `%${search.replace(/[\\%_]/g, '\\$&')}%`,
        });
      const total = await query.getCount();
      const items = await query
        .select('point.type', 'type')
        .addSelect('point.id', 'id')
        .addSelect('COALESCE(center.name, logistics.name)', 'name')
        .orderBy('COALESCE(center.name, logistics.name)', 'ASC')
        .addOrderBy('point.id', 'ASC')
        .offset(paginationOffset(options))
        .limit(options.limit)
        .getRawMany<Pick<PointEntity, 'type' | 'id'> & { name: string }>();
      return { items, total, page: options.page, limit: options.limit };
    });
  }
}
