import { Injectable } from '@nestjs/common';

export interface UserRow {
  id: string;
  roles: string[];
  permissions: string[];
  suspended: boolean;
}

/** Stands in for your own repository or database. */
@Injectable()
export class UsersService {
  private readonly rows: Record<string, UserRow> = {
    'sub-ada': { id: 'u-ada', roles: ['editor'], permissions: ['posts.write'], suspended: false },
    'sub-bob': { id: 'u-bob', roles: [], permissions: [], suspended: true },
  };

  async findBySubject(subject: string): Promise<UserRow | null> {
    return this.rows[subject] ?? null;
  }
}
