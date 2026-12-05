import { IsIn, IsString, MinLength } from 'class-validator';

export class PointReferenceDto {
  @IsIn(['distribution-center', 'logistics-point'])
  type!: 'distribution-center' | 'logistics-point';

  @IsString()
  @MinLength(1)
  id!: string;
}
