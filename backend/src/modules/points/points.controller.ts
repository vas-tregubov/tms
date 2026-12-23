import { Controller, Get, Query } from '@nestjs/common';

import { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { PointsService } from './points.service';

@Controller('points')
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.points.findAll(query);
  }
}
