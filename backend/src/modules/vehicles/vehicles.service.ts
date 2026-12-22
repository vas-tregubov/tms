import { Injectable } from '@nestjs/common';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { VehiclesRepository } from './vehicles.repository';

@Injectable()
export class VehiclesService {
  constructor(private readonly vehicles: VehiclesRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const result = await this.vehicles.findAll(query);
    return {
      ...result,
      items: result.items.map((vehicle) => ({
        id: vehicle.id,
        code: vehicle.code,
        registrationNumber: vehicle.registrationNumber,
        type: vehicle.type,
        maxWeightKg: vehicle.maxWeightKg,
        maxVolumeM3: vehicle.maxVolumeM3,
        status: vehicle.status,
      })),
    };
  }
}
