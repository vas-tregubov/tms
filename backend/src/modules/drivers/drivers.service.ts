import { Injectable } from '@nestjs/common';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { DriversRepository } from './drivers.repository';

@Injectable()
export class DriversService {
  constructor(private readonly drivers: DriversRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const result = await this.drivers.findAll(query);
    return {
      ...result,
      items: result.items.map(
        ({ id, firstName, lastName, middleName, phone }) => ({
          id,
          firstName,
          lastName,
          middleName,
          phone,
        }),
      ),
    };
  }
}
