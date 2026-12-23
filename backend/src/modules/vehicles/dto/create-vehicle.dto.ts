import {
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  NotContains,
} from 'class-validator';

import type { DirectoryStatus } from '../../../shared/domain/directory-status';

export class CreateVehicleDto {
  @IsDefined()
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  registrationNumber!: string;

  @IsDefined()
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  type!: string;

  @IsDefined()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  maxWeightKg!: number;

  @IsDefined()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  maxVolumeM3!: number;

  @IsDefined()
  @IsIn(['available', 'unavailable'])
  status!: DirectoryStatus;
}
