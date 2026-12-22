import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';

import type { DirectoryStatus } from '../../shared/domain/directory-status';

@Entity('vehicles')
@Check('vehicles_directory_status', "status IN ('available', 'unavailable')")
export class VehicleEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text', { unique: true, default: () => 'next_vehicle_code()' })
  code!: string;

  @Index('vehicles_current_registration', {
    unique: true,
    where: 'archived_at IS NULL',
  })
  @Column('text', { name: 'registration_number' })
  registrationNumber!: string;

  @Column('text')
  type!: string;

  @Column('integer', { name: 'max_weight_kg' })
  maxWeightKg!: number;

  @Column('numeric', {
    name: 'max_volume_m3',
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  maxVolumeM3!: number;

  @Column('text')
  status!: DirectoryStatus;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
