import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';

import { PointEntity } from '../points/point.entity';

@Entity('distribution_centers')
@Check('distribution_centers_name_nonblank', "btrim(name) <> ''")
@Check('distribution_centers_address_nonblank', "btrim(address) <> ''")
@Check(
  'distribution_centers_coordinates',
  `(latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)`,
)
export class DistributionCenterEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @OneToOne(() => PointEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id' })
  point!: PointEntity;

  @Column('text')
  name!: string;

  @Column('text')
  address!: string;

  @Column('double precision', { nullable: true })
  latitude!: number | null;

  @Column('double precision', { nullable: true })
  longitude!: number | null;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
