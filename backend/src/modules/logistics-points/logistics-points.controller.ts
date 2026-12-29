import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { ListQueryDto } from '../../infrastructure/http/list-query.dto';
import { LogisticsPointsService } from './logistics-points.service';
import { CreateLogisticsPointDto } from './dto/create-logistics-point.dto';
import { UpdateLogisticsPointDto } from './dto/update-logistics-point.dto';

@Controller('logistics-points')
export class LogisticsPointsController {
  constructor(private readonly points: LogisticsPointsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.points.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.points.findById(id);
  }

  @Post()
  async create(
    @Body() input: CreateLogisticsPointDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const point = await this.points.create(input);
    response.location(`/api/logistics-points/${point.id}`);
    return point;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() changes: UpdateLogisticsPointDto,
  ) {
    return this.points.update(id, changes);
  }
}
