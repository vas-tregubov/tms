import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';

import type { DirectoryStatus } from '../../shared/domain/directory-status';
import { PointEntity } from '../points/point.entity';

@Entity('distribution_centers')
@Check(
  'distribution_centers_directory_status',
  "status IN ('available', 'unavailable')",
)
@Check('distribution_centers_name_nonblank', "btrim(name) <> ''")
@Check('distribution_centers_city_nonblank', "btrim(city) <> ''")
@Check('distribution_centers_address_nonblank', "btrim(address) <> ''")
@Check(
  'distribution_centers_coordinates',
  `(latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)`,
)
export class DistributionCenterEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('text', {
    unique: true,
    default: () => 'next_distribution_center_code()',
  })
  code!: string;

  @OneToOne(() => PointEntity, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id' })
  point!: PointEntity;

  @Column('text')
  name!: string;

  @Column('text')
  city!: string;

  @Column('text')
  address!: string;

  @Column('double precision', { nullable: true })
  latitude!: number | null;

  @Column('double precision', { nullable: true })
  longitude!: number | null;

  @Column('text')
  status!: DirectoryStatus;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
