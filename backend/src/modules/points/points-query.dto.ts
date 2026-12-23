import { NotContains } from 'class-validator';

import { ListQueryDto } from '../../infrastructure/http/list-query.dto';

export class PointsQueryDto extends ListQueryDto {
  @NotContains('\u0000')
  declare search?: string;
}
