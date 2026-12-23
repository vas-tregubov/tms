import { Controller, Get, Query } from '@nestjs/common';

import { PointsQueryDto } from './points-query.dto';
import { PointsService } from './points.service';

@Controller('points')
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get()
  findAll(@Query() query: PointsQueryDto) {
    return this.points.findAll(query);
  }
}
