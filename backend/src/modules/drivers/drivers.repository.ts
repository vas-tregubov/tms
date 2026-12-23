import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';

import type { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { DriverEntity } from './driver.entity';

type DriverFields = Pick<
  DriverEntity,
  'firstName' | 'lastName' | 'middleName' | 'phone' | 'status'
>;
export type DriverRecord = DriverFields & Pick<DriverEntity, 'id' | 'code'>;

@Injectable()
export class DriversRepository {
  constructor(private readonly source: DataSource) {}

  async findAll(options: ListQueryDto) {
    const query = this.source
      .getRepository(DriverEntity)
      .createQueryBuilder('driver')
      .where('driver.archivedAt IS NULL');
    const search = options.search?.trim();
    if (search)
      query.andWhere(
        "concat_ws(' ', driver.code, driver.lastName, driver.firstName, driver.middleName, driver.phone) ILIKE :search",
        { search: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    const [items, total] = await query
      .orderBy('driver.lastName', 'ASC')
      .addOrderBy('driver.firstName', 'ASC')
      .addOrderBy('driver.middleName', 'ASC', 'NULLS FIRST')
      .addOrderBy('driver.id', 'ASC')
      .skip((options.page - 1) * options.limit)
      .take(options.limit)
      .getManyAndCount();
    return { items, total, page: options.page, limit: options.limit };
  }

  findById(id: string) {
    return this.source
      .getRepository(DriverEntity)
      .findOneBy({ id, archivedAt: IsNull() });
  }

  create({ firstName, lastName, middleName, phone, status }: DriverFields) {
    return this.source
      .getRepository(DriverEntity)
      .save({ firstName, lastName, middleName, phone, status });
  }

  async update(
    id: string,
    { firstName, lastName, middleName, phone, status }: Partial<DriverFields>,
  ): Promise<DriverRecord | null> {
    const result = await this.source
      .getRepository(DriverEntity)
      .createQueryBuilder()
      .update()
      .set({ firstName, lastName, middleName, phone, status })
      .where({ id, archivedAt: IsNull() })
      .returning(
        'id, code, first_name AS "firstName", last_name AS "lastName", middle_name AS "middleName", phone, status',
      )
      .execute();
    const rows = result.raw as DriverRecord[];
    return rows[0] ?? null;
  }
}
