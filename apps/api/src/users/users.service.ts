import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { JwtAccessPayload } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import type { ListUsersQuery, UpdateUserRoleInput } from './users.schemas';

export interface UserListItem {
  id: string;
  email: string;
  role: 'USER' | 'OWNER' | 'ADMIN';
  createdAt: string;
}

export interface PaginatedUserResponse {
  items: UserListItem[];
  page: number;
  pageSize: number;
  total: number;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<UserListItem[]> {
    const users = await this.prisma.user.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      take: 50,
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return users.map((user) => this.toUserListItem(user));
  }

  async listForAdmin(query: ListUsersQuery): Promise<PaginatedUserResponse> {
    const where = query.search
      ? {
          email: {
            contains: query.search,
            mode: 'insensitive' as const,
          },
        }
      : undefined;

    const skip = (query.page - 1) * query.pageSize;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: query.pageSize,
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((user) => this.toUserListItem(user)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async updateUserRole(
    actor: JwtAccessPayload,
    userId: string,
    input: UpdateUserRoleInput,
  ): Promise<UserListItem> {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
    }

    if (actor.sub === existing.id && input.role !== UserRole.ADMIN) {
      throw new BadRequestException({
        code: 'INVALID_ROLE_CHANGE',
        message: 'You cannot remove your own admin role.',
      });
    }

    if (existing.role === UserRole.ADMIN && input.role !== UserRole.ADMIN) {
      const adminsCount = await this.prisma.user.count({
        where: {
          role: UserRole.ADMIN,
        },
      });

      if (adminsCount <= 1) {
        throw new ConflictException({
          code: 'LAST_ADMIN_PROTECTED',
          message: 'At least one admin account must remain active.',
        });
      }
    }

    const updated = await this.prisma.user.update({
      where: {
        id: existing.id,
      },
      data: {
        role: input.role,
      },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return this.toUserListItem(updated);
  }

  private toUserListItem(user: {
    id: string;
    email: string;
    role: UserRole;
    createdAt: Date;
  }): UserListItem {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
