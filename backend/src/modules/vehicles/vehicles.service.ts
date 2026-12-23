import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import { type VehicleRecord, VehiclesRepository } from './vehicles.repository';
import type { CreateVehicleDto } from './dto/create-vehicle.dto';
import type { UpdateVehicleDto } from './dto/update-vehicle.dto';

const toVehicleResponse = ({
  id,
  code,
  registrationNumber,
  type,
  maxWeightKg,
  maxVolumeM3,
  status,
}: VehicleRecord) => ({
  id,
  code,
  registrationNumber,
  type,
  maxWeightKg,
  maxVolumeM3,
  status,
});

@Injectable()
export class VehiclesService {
  constructor(private readonly vehicles: VehiclesRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const result = await this.vehicles.findAll(query);
    return {
      ...result,
      items: result.items.map(toVehicleResponse),
    };
  }

  async findById(id: string) {
    const vehicle = await this.vehicles.findById(id);
    if (!vehicle) throw new NotFoundException();
    return toVehicleResponse(vehicle);
  }

  async create(input: CreateVehicleDto) {
    const vehicle = await this.withRegistrationConflict(() =>
      this.vehicles.create(input),
    );
    return toVehicleResponse(vehicle);
  }

  async update(id: string, changes: UpdateVehicleDto) {
    if (!Object.values(changes).some((value) => value !== undefined))
      throw new RequestValidationException([
        {
          field: '$',
          code: 'EMPTY_PATCH',
          message: 'At least one editable field is required.',
        },
      ]);
    const vehicle = await this.withRegistrationConflict(() =>
      this.vehicles.update(id, changes),
    );
    if (!vehicle) throw new NotFoundException();
    return toVehicleResponse(vehicle);
  }

  private async withRegistrationConflict<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const details = error.driverError as {
          code?: string;
          constraint?: string;
        };
        if (
          details.code === '23505' &&
          details.constraint === 'vehicles_current_registration'
        )
          throw new ConflictException();
      }
      throw error;
    }
  }
}
