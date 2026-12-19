import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { RouteEntity } from '../routes/route.entity';
import { TripEntity } from './trip.entity';

@Index('trip_routes_route', ['routeId'], { unique: true })
@Index('trip_routes_trip_position', ['tripId', 'position'], { unique: true })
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
}
