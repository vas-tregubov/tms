import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

import type { DirectoryStatus } from '../../shared/domain/directory-status';

@Entity('drivers')
@Check('drivers_directory_status', "status IN ('available', 'unavailable')")
export class DriverEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text', { unique: true, default: () => 'next_driver_code()' })
  code!: string;

  @Column('text', { name: 'first_name' })
  firstName!: string;

  @Column('text', { name: 'last_name' })
  lastName!: string;

  @Column('text', { name: 'middle_name', nullable: true })
  middleName!: string | null;

  @Column('text')
  phone!: string;

  @Column('text')
  status!: DirectoryStatus;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
