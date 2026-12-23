import { IsIn } from 'class-validator';

import type { TripStatus } from '../trip.entity';

export class ChangeTripStatusDto {
  @IsIn(['created', 'assigned', 'intransit', 'completed'])
  status!: TripStatus;
}
