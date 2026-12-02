import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';

import { DistributionCenterEntity } from '../distribution-centers/distribution-center.entity';
import { LogisticsPointEntity } from '../logistics-points/logistics-point.entity';

export type RouteStatus = 'created' | 'assigned' | 'intransit' | 'completed';

@Entity('routes')
@Check(
  'routes_start_point_xor',
  '(start_distribution_center_id IS NOT NULL) <> (start_logistics_point_id IS NOT NULL)',
)
@Check(
  'routes_end_point_xor',
  '(end_distribution_center_id IS NOT NULL) <> (end_logistics_point_id IS NOT NULL)',
)
@Check(
  'routes_status',
  "status IN ('created', 'assigned', 'intransit', 'completed')",
)
@Check(
  'routes_start_time_minute',
  "start_time < TIME '24:00' AND EXTRACT(SECOND FROM start_time) = 0",
)
@Check(
  'routes_end_time_minute',
  "end_time < TIME '24:00' AND EXTRACT(SECOND FROM end_time) = 0",
)
export class RouteEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text', { unique: true, default: () => 'next_route_number()' })
  number!: string;

  @Column('date')
  date!: string;

  @Index('routes_start_dc', {
    where: 'start_distribution_center_id IS NOT NULL',
  })
  @Column('uuid', { name: 'start_distribution_center_id', nullable: true })
  startDistributionCenterId!: string | null;

  @Index('routes_start_lp', { where: 'start_logistics_point_id IS NOT NULL' })
  @Column('uuid', { name: 'start_logistics_point_id', nullable: true })
  startLogisticsPointId!: string | null;

  @Index('routes_end_dc', { where: 'end_distribution_center_id IS NOT NULL' })
  @Column('uuid', { name: 'end_distribution_center_id', nullable: true })
  endDistributionCenterId!: string | null;

  @Index('routes_end_lp', { where: 'end_logistics_point_id IS NOT NULL' })
  @Column('uuid', { name: 'end_logistics_point_id', nullable: true })
  endLogisticsPointId!: string | null;

  @ManyToOne(() => DistributionCenterEntity, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'start_distribution_center_id' })
  startDistributionCenter!: DistributionCenterEntity | null;

  @ManyToOne(() => LogisticsPointEntity, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'start_logistics_point_id' })
  startLogisticsPoint!: LogisticsPointEntity | null;

  @ManyToOne(() => DistributionCenterEntity, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'end_distribution_center_id' })
  endDistributionCenter!: DistributionCenterEntity | null;

  @ManyToOne(() => LogisticsPointEntity, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'end_logistics_point_id' })
  endLogisticsPoint!: LogisticsPointEntity | null;

  @Column('time', { name: 'start_time', precision: 0 })
  startTime!: string;

  @Column('time', { name: 'end_time', precision: 0 })
  endTime!: string;

  @Column('text', { default: 'created' })
  status!: RouteStatus;

  @Column('text', { nullable: true })
  comment!: string | null;
}
