import { Controller, Get, Query } from '@nestjs/common';

import { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { VehiclesService } from './vehicles.service';

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.vehicles.findAll(query);
  }
}
