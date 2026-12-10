import { Type } from 'class-transformer';
import { IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

import { RequestValidationException } from './request-validation.pipe';

export class PaginationQueryDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page = 1;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class ListQueryDto extends PaginationQueryDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  search?: string;
}

export const paginationOffset = (query: PaginationQueryDto): number => {
  const offset = (query.page - 1) * query.limit;
  if (!Number.isSafeInteger(offset))
    throw new RequestValidationException([
      {
        field: 'page',
        code: 'INVALID_VALUE',
        message: 'Pagination offset is too large.',
      },
    ]);
  return offset;
};
