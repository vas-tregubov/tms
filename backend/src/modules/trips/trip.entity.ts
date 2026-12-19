import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { DriverEntity } from '../drivers/driver.entity';
import { VehicleEntity } from '../vehicles/vehicle.entity';
import { TripRouteEntity } from './trip-route.entity';

export type TripStatus = 'created' | 'assigned' | 'intransit' | 'completed';

@Entity('trips')
export class TripEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text', { unique: true, default: () => 'next_trip_number()' })
  number!: string;

  @Column('uuid', { name: 'driver_id' })
  driverId!: string;

  @ManyToOne(() => DriverEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'driver_id' })
  driver!: Relation<DriverEntity>;

  @Column('uuid', { name: 'vehicle_id' })
  vehicleId!: string;

  @ManyToOne(() => VehicleEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vehicle_id' })
  vehicle!: Relation<VehicleEntity>;

  @Column('timestamptz', { name: 'starts_at' })
  startsAt!: Date;

  @Column('timestamptz', { name: 'ends_at' })
  endsAt!: Date;

  @Column('text', { default: 'assigned' })
  status!: TripStatus;

  @Column('text', { nullable: true })
  comment!: string | null;

  @Column('timestamptz', { name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @OneToMany(() => TripRouteEntity, (membership) => membership.trip)
  memberships!: TripRouteEntity[];

  // Populated only by the list query's batched relation count.
  routeCount!: number;
}
