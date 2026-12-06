import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';

import { PointEntity } from '../points/point.entity';

export type RouteStatus = 'created' | 'assigned' | 'intransit' | 'completed';

@Entity('routes')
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

  @Index('routes_start_point')
  @Column('uuid', { name: 'start_point_id' })
  startPointId!: string;

  @Index('routes_end_point')
  @Column('uuid', { name: 'end_point_id' })
  endPointId!: string;

  @ManyToOne(() => PointEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'start_point_id' })
  startPoint!: PointEntity;

  @ManyToOne(() => PointEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'end_point_id' })
  endPoint!: PointEntity;

  @Column('time', { name: 'start_time', precision: 0 })
  startTime!: string;

  @Column('time', { name: 'end_time', precision: 0 })
  endTime!: string;

  @Column('text', { default: 'created' })
  status!: RouteStatus;

  @Column('text', { nullable: true })
  comment!: string | null;
}
