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
import { DriversService } from './drivers.service';
import { CreateDriverDto } from './dto/create-driver.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';

@Controller('drivers')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.drivers.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.drivers.findById(id);
  }

  @Post()
  async create(
    @Body() input: CreateDriverDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const driver = await this.drivers.create(input);
    response.location(`/api/drivers/${driver.id}`);
    return driver;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() changes: UpdateDriverDto,
  ) {
    return this.drivers.update(id, changes);
  }
}
