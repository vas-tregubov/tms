import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { UserRole } from './user-role';
import { UserEntity } from './user.entity';

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  middleName?: string | null;
  phone: string;
  email: string;
  role: UserRole;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly source: DataSource) {}

  async create(input: CreateUserInput): Promise<UserEntity> {
    for (const field of ['firstName', 'lastName', 'phone', 'email'] as const) {
      if (typeof input[field] !== 'string' || !input[field].trim())
        throw new TypeError(`${field} must be a nonblank string`);
    }
    if (input.middleName != null && typeof input.middleName !== 'string')
      throw new TypeError('middleName must be a string or null');

    if (input.role !== 'dispatcher' && input.role !== 'admin')
      throw new TypeError('role must be dispatcher or admin');

    const repository = this.source.getRepository(UserEntity);
    return repository.save(
      repository.create({
        firstName: input.firstName,
        lastName: input.lastName,
        middleName: input.middleName ?? null,
        phone: input.phone,
        email: input.email.trim().toLowerCase(),
        role: input.role,
      }),
    );
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.source.getRepository(UserEntity).findOneBy({ id });
  }
}
