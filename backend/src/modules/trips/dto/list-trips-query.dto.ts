import { IsDateString, IsIn, Matches, ValidateIf } from 'class-validator';

import { ListQueryDto } from '../../../infrastructure/http/list-query.dto';
import type { TripStatus } from '../trip-route.entity';

export class ListTripsQueryDto extends ListQueryDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateFrom?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateTo?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(['created', 'assigned', 'intransit', 'completed'])
  status?: TripStatus;
}
