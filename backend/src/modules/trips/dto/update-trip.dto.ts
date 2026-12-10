import { ValidateIf } from 'class-validator';

import { CreateTripDto } from './create-trip.dto';

// Known, well-formed but unapproved changes receive 409; unknown properties receive 400.
export class UpdateTripDto extends CreateTripDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  declare startsAt: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  declare endsAt: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  declare routeIds: string[];

  @ValidateIf((_, value: unknown) => value !== undefined)
  declare driverId: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  declare vehicleId: string;
}
