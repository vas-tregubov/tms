import { Type } from 'class-transformer';
import {
  IsDateString,
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';

import { PointReferenceDto } from './point-reference.dto';

export class CreateRouteDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => PointReferenceDto)
  startPoint!: PointReferenceDto;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => PointReferenceDto)
  endPoint!: PointReferenceDto;

  @IsString()
  @Matches(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
  startTime!: string;

  @IsString()
  @Matches(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
  endTime!: string;

  @IsOptional()
  @IsString()
  comment?: string | null;
}
