import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('drivers')
export class DriverEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('text', { name: 'first_name' })
  firstName!: string;

  @Column('text', { name: 'last_name' })
  lastName!: string;

  @Column('text', { name: 'middle_name', nullable: true })
  middleName!: string | null;

  @Column('text')
  phone!: string;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
