import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';

import type { UserRole } from './user-role';

@Entity('users')
@Check('users_role', "role IN ('dispatcher', 'admin')")
@Index('users_email_unique', { synchronize: false })
export class UserEntity {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' })
  id!: string;

  @Column('varchar', { name: 'first_name' })
  firstName!: string;

  @Column('varchar', { name: 'last_name' })
  lastName!: string;

  @Column('varchar', { name: 'middle_name', nullable: true })
  middleName!: string | null;

  @Column('varchar')
  phone!: string;

  @Column('varchar')
  email!: string;

  @Column('varchar')
  role!: UserRole;
}
