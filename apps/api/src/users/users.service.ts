import { Injectable } from '@nestjs/common';

export interface UserListItem {
  id: string;
  email: string;
  role: 'USER' | 'OWNER' | 'ADMIN';
}

@Injectable()
export class UsersService {
  list(): UserListItem[] {
    return [];
  }
}
