import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { RouteEntity } from '../routes/route.entity';
import { TripEntity } from './trip.entity';

export type RouteSnapshot = {
  id: string;
  number: string;
  date: string;
  startPoint: {
    id: string;
    type: 'distribution-center' | 'logistics-point';
    name: string;
  };
  endPoint: {
    id: string;
    type: 'distribution-center' | 'logistics-point';
    name: string;
  };
  startTime: string;
  endTime: string;
  comment: string | null;
};

export type TripStatus = 'created' | 'assigned' | 'intransit' | 'completed';

@Entity('trip_routes')
export class TripRouteEntity {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Column('uuid', { name: 'trip_id' })
  tripId!: string;

  @ManyToOne(() => TripEntity, (trip) => trip.memberships, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'trip_id' })
  trip!: Relation<TripEntity>;

  @Column('uuid', { name: 'route_id' })
  routeId!: string;

  @ManyToOne(() => RouteEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'route_id' })
  route!: Relation<RouteEntity>;

  @Column('integer')
  position!: number;

  @Column('jsonb', { name: 'route_snapshot' })
  routeSnapshot!: RouteSnapshot;

  @Column('timestamptz', {
    name: 'assigned_at',
    default: () => 'clock_timestamp()',
  })
  assignedAt!: Date;

  @Column('text', { name: 'assigned_by' })
  assignedBy!: string;

  @Column('timestamptz', { name: 'released_at', nullable: true })
  releasedAt!: Date | null;

  @Column('text', { name: 'released_by', nullable: true })
  releasedBy!: string | null;

  @Column('text', { name: 'release_reason', nullable: true })
  releaseReason!: string | null;
}
