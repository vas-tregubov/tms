import { Controller, Get, Query } from '@nestjs/common';

import { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { DriversService } from './drivers.service';

@Controller('drivers')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.drivers.findAll(query);
  }
}
