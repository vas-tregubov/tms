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
import { ChangeTripStatusDto } from './dto/change-trip-status.dto';
import { CreateTripDto } from './dto/create-trip.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { TripsService } from './trips.service';

@Controller('trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Get()
  findAll(@Query() query: ListTripsQueryDto) {
    return this.trips.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.trips.findById(id);
  }

  @Post()
  async create(
    @Body() input: CreateTripDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const trip = await this.trips.create(input);
    response.location(`/api/trips/${trip.id}`);
    return trip;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateTripDto,
  ) {
    return this.trips.update(id, input);
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: ChangeTripStatusDto,
  ) {
    return this.trips.changeStatus(id, input);
  }

  @Get(':id/status-history')
  history(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.trips.history(id, query);
  }
}
