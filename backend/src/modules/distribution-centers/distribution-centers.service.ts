import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';

import { ApiException } from '../../infrastructure/http/api.exception';
import {
  type ListQueryDto,
  paginationOffset,
} from '../../infrastructure/http/list-query.dto';
import { RequestValidationException } from '../../infrastructure/http/request-validation.pipe';
import type { DistributionCenterEntity } from './distribution-center.entity';
import {
  DistributionCenterRenameConflict,
  DistributionCentersRepository,
} from './distribution-centers.repository';
import type { CreateDistributionCenterDto } from './dto/create-distribution-center.dto';
import type { UpdateDistributionCenterDto } from './dto/update-distribution-center.dto';

const toResponse = ({
  id,
  code,
  name,
  city,
  address,
  latitude,
  longitude,
  status,
}: DistributionCenterEntity) => ({
  id,
  code,
  name,
  city,
  address,
  latitude,
  longitude,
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
export class DistributionCentersService {
  constructor(private readonly centers: DistributionCentersRepository) {}

  async findAll(query: ListQueryDto) {
    paginationOffset(query);
    const page = await this.centers.findAll(query);
    return { ...page, items: page.items.map(toResponse) };
  }

  async findById(id: string) {
    const center = await this.centers.findById(id);
    if (!center) throw new NotFoundException();
    return toResponse(center);
  }

  async create(input: CreateDistributionCenterDto) {
    validateCoordinates(input.latitude, input.longitude);
    return toResponse(await this.centers.create(input));
  }

  async update(id: string, input: UpdateDistributionCenterDto) {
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
      const center = await this.centers.update(id, input);
      if (!center) throw new NotFoundException();
      return toResponse(center);
    } catch (error) {
      if (error instanceof DistributionCenterRenameConflict) {
        throw new ApiException(HttpStatus.CONFLICT, {
          code: 'BUSINESS_RULE_NOT_APPROVED',
          message:
            'A distribution center referenced by a completed route cannot be renamed.',
        });
      }
      throw error;
    }
  }
}
