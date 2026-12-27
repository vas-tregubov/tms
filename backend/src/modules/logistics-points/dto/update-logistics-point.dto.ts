import {
  IsIn,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  NotContains,
  ValidateIf,
} from 'class-validator';

import type { DirectoryStatus } from '../../../shared/domain/directory-status';

export class UpdateLogisticsPointDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  name?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  city?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  address?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @NotContains('\u0000')
  schedule?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(['available', 'unavailable'])
  status?: DirectoryStatus;

  @ValidateIf((_, value: unknown) => value != null)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ValidateIf((_, value: unknown) => value != null)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;
}
