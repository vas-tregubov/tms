import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('vehicles')
export class VehicleEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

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
  status!: string;

  @Column('timestamptz', { name: 'archived_at', nullable: true })
  archivedAt!: Date | null;
}
