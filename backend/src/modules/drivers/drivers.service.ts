import { Injectable, NotFoundException } from '@nestjs/common';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import { type DriverRecord, DriversRepository } from './drivers.repository';
import type { CreateDriverDto } from './dto/create-driver.dto';
import type { UpdateDriverDto } from './dto/update-driver.dto';

const toDriverResponse = ({
  id,
  code,
  firstName,
  lastName,
  middleName,
  phone,
  status,
}: DriverRecord) => ({
  id,
  code,
  firstName,
  lastName,
  middleName,
  phone,
  status,
});

@Injectable()
export class DriversService {
  constructor(private readonly drivers: DriversRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const result = await this.drivers.findAll(query);
    return {
      ...result,
      items: result.items.map(toDriverResponse),
    };
  }

  async findById(id: string) {
    const driver = await this.drivers.findById(id);
    if (!driver) throw new NotFoundException();
    return toDriverResponse(driver);
  }

  async create(input: CreateDriverDto) {
    const driver = await this.drivers.create({
      ...input,
      middleName: input.middleName ?? null,
    });
    return toDriverResponse(driver);
  }

  async update(id: string, changes: UpdateDriverDto) {
    if (!Object.values(changes).some((value) => value !== undefined))
      throw new RequestValidationException([
        {
          field: '$',
          code: 'EMPTY_PATCH',
          message: 'At least one editable field is required.',
        },
      ]);
    const driver = await this.drivers.update(id, changes);
    if (!driver) throw new NotFoundException();
    return toDriverResponse(driver);
  }
}
