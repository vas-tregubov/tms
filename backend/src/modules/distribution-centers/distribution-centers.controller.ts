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
import { DistributionCentersService } from './distribution-centers.service';
import { CreateDistributionCenterDto } from './dto/create-distribution-center.dto';
import { UpdateDistributionCenterDto } from './dto/update-distribution-center.dto';

@Controller('distribution-centers')
export class DistributionCentersController {
  constructor(private readonly centers: DistributionCentersService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.centers.findAll(query);
  }

  @Get(':id')
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.centers.findById(id);
  }

  @Post()
  async create(
    @Body() input: CreateDistributionCenterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const center = await this.centers.create(input);
    response.location(`/api/distribution-centers/${center.id}`);
    return center;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() changes: UpdateDistributionCenterDto,
  ) {
    return this.centers.update(id, changes);
  }
}
