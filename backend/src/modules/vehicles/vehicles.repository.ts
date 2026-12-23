import { Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';

import type { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { VehicleEntity } from './vehicle.entity';

type VehicleFields = Pick<
  VehicleEntity,
  'registrationNumber' | 'type' | 'maxWeightKg' | 'maxVolumeM3' | 'status'
>;
export type VehicleRecord = VehicleFields & Pick<VehicleEntity, 'id' | 'code'>;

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

  findById(id: string) {
    return this.source
      .getRepository(VehicleEntity)
      .findOneBy({ id, archivedAt: IsNull() });
  }

  create({
    registrationNumber,
    type,
    maxWeightKg,
    maxVolumeM3,
    status,
  }: VehicleFields) {
    return this.source.getRepository(VehicleEntity).save({
      registrationNumber: registrationNumber.trim(),
      type,
      maxWeightKg,
      maxVolumeM3,
      status,
    });
  }

  async update(
    id: string,
    {
      registrationNumber,
      type,
      maxWeightKg,
      maxVolumeM3,
      status,
    }: Partial<VehicleFields>,
  ): Promise<VehicleRecord | null> {
    const result = await this.source
      .getRepository(VehicleEntity)
      .createQueryBuilder()
      .update()
      .set({
        registrationNumber: registrationNumber?.trim(),
        type,
        maxWeightKg,
        maxVolumeM3,
        status,
      })
      .where({ id, archivedAt: IsNull() })
      .returning(
        'id, code, registration_number AS "registrationNumber", type, max_weight_kg AS "maxWeightKg", max_volume_m3 AS "maxVolumeM3", status',
      )
      .execute();
    const rows = result.raw as VehicleRecord[];
    const row = rows[0];
    return row ? { ...row, maxVolumeM3: Number(row.maxVolumeM3) } : null;
  }
}
