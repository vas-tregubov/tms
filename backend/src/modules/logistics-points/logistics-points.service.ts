import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';

import { ApiException } from '../../infrastructure/http/api.exception';
import {
  type ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import type { LogisticsPointEntity } from './logistics-point.entity';
import {
  LogisticsPointRenameConflict,
  LogisticsPointsRepository,
} from './logistics-points.repository';
import type { CreateLogisticsPointDto } from './dto/create-logistics-point.dto';
import type { UpdateLogisticsPointDto } from './dto/update-logistics-point.dto';

const toResponse = ({
  id,
  code,
  name,
  city,
  address,
  latitude,
  longitude,
  schedule,
  status,
}: LogisticsPointEntity) => ({
  id,
  code,
  name,
  city,
  address,
  latitude,
  longitude,
  schedule,
  status,
});

const validateCoordinates = (
  latitude?: number | null,
  longitude?: number | null,
) => {
  if (
    (latitude === undefined) !== (longitude === undefined) ||
    (latitude === null) !== (longitude === null)
  ) {
    throw new RequestValidationException([
      {
        field: 'latitude',
        code: 'INVALID_VALUE',
        message: 'Supply or clear latitude and longitude together.',
      },
    ]);
  }
};

@Injectable()
export class LogisticsPointsService {
  constructor(private readonly points: LogisticsPointsRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const page = await this.points.findAll(query);
    return { ...page, items: page.items.map(toResponse) };
  }

  async findById(id: string) {
    const point = await this.points.findById(id);
    if (!point) throw new NotFoundException();
    return toResponse(point);
  }

  async create(input: CreateLogisticsPointDto) {
    validateCoordinates(input.latitude, input.longitude);
    return toResponse(await this.points.create(input));
  }

  async update(id: string, input: UpdateLogisticsPointDto) {
    if (!Object.values(input).some((value) => value !== undefined)) {
      throw new RequestValidationException([
        {
          field: '$',
          code: 'EMPTY_PATCH',
          message: 'At least one editable field is required.',
        },
      ]);
    }
    validateCoordinates(input.latitude, input.longitude);
    try {
      const point = await this.points.update(id, input);
      if (!point) throw new NotFoundException();
      return toResponse(point);
    } catch (error) {
      if (error instanceof LogisticsPointRenameConflict) {
        throw new ApiException(HttpStatus.CONFLICT, {
          code: 'BUSINESS_RULE_NOT_APPROVED',
          message:
            'A logistics point referenced by a completed route cannot be renamed.',
        });
      }
      throw error;
    }
  }
}
