import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  NotContains,
  ValidateIf,
} from 'class-validator';

import type { DirectoryStatus } from '../../../shared/domain/directory-status';
import { DRIVER_STATUSES } from './create-driver.dto';

export class UpdateDriverDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  firstName?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  lastName?: string;

  @IsOptional()
  @IsString()
  @NotContains('\u0000')
  middleName?: string | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  phone?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(DRIVER_STATUSES)
  status?: DirectoryStatus;
}
