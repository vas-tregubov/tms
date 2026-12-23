import {
  IsDefined,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  NotContains,
} from 'class-validator';

import type { DirectoryStatus } from '../../../shared/domain/directory-status';

export const DRIVER_STATUSES = [
  'available',
  'unavailable',
] as const satisfies readonly DirectoryStatus[];

export class CreateDriverDto {
  @IsDefined()
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  firstName!: string;

  @IsDefined()
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  lastName!: string;

  @IsOptional()
  @IsString()
  @NotContains('\u0000')
  middleName?: string | null;

  @IsDefined()
  @IsString()
  @Matches(/\S/u)
  @NotContains('\u0000')
  phone!: string;

  @IsDefined()
  @IsIn(DRIVER_STATUSES)
  status!: DirectoryStatus;
}
