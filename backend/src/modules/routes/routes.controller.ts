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

import { PaginationQueryDto } from '../../infrastructure/http/list-query.dto';
import { CreateRouteDto } from './dto/create-route.dto';
import { ListRoutesQueryDto } from './dto/list-routes-query.dto';
import { UpdateRouteDto } from './dto/update-route.dto';
import { RoutesService } from './routes.service';

@Controller('routes')
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Get()
  findAll(@Query() query: ListRoutesQueryDto) {
    return this.routes.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.routes.findById(id);
  }

  @Get(':id/status-history')
  history(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.routes.history(id, query);
  }

  @Post()
  async create(
    @Body() input: CreateRouteDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const route = await this.routes.create(input);
    response.location(`/api/routes/${route.id}`);
    return route;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() changes: UpdateRouteDto,
  ) {
    return this.routes.update(id, changes);
  }
}
