import { Check, Column, Entity, OneToOne, PrimaryColumn } from 'typeorm';

import { DistributionCenterEntity } from '../distribution-centers/distribution-center.entity';
import { LogisticsPointEntity } from '../logistics-points/logistics-point.entity';

export type PointType = 'distribution-center' | 'logistics-point';

@Entity('points')
@Check('points_type', "type IN ('distribution-center', 'logistics-point')")
export class PointEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text')
  type!: PointType;

  @OneToOne(() => DistributionCenterEntity, (center) => center.point)
  distributionCenter!: DistributionCenterEntity | null;

  @OneToOne(() => LogisticsPointEntity, (point) => point.point)
  logisticsPoint!: LogisticsPointEntity | null;
}
