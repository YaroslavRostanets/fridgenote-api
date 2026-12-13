import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isUniqueViolation } from '../common/db-errors.js';
import { User } from './user.entity.js';

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** INSERT ... ON CONFLICT (google_id) DO UPDATE — один атомарний запит. */
  async upsertFromGoogle(profile: GoogleProfile): Promise<User> {
    try {
      await this.users.upsert(profile, { conflictPaths: ['googleId'] });
    } catch (error) {
      // email уже належить іншому Google-акаунту
      if (isUniqueViolation(error, 'UQ_users_email')) {
        throw new ConflictException('Email already linked to another Google account');
      }
      throw error;
    }
    return this.users.findOneByOrFail({ googleId: profile.googleId });
  }
}
