import { Injectable } from '@nestjs/common';

import {
  ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { PointsRepository } from './points.repository';

@Injectable()
export class PointsService {
  constructor(private readonly points: PointsRepository) {}

  findAll(query: ListQueryDto) {
    paginationOffset(query);
    return this.points.findAll(query);
  }
}
