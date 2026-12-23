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
import { VehiclesService } from './vehicles.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.vehicles.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.vehicles.findById(id);
  }

  @Post()
  async create(
    @Body() input: CreateVehicleDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const vehicle = await this.vehicles.create(input);
    response.location(`/api/vehicles/${vehicle.id}`);
    return vehicle;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() changes: UpdateVehicleDto,
  ) {
    return this.vehicles.update(id, changes);
  }
}
