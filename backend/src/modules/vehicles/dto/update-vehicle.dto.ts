import {
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';

import type { DirectoryStatus } from '../../../shared/domain/directory-status';

export class UpdateVehicleDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  registrationNumber?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  type?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  maxWeightKg?: number;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  maxVolumeM3?: number;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(['available', 'unavailable'])
  status?: DirectoryStatus;
}
