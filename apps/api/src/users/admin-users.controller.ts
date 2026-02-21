import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtAccessPayload } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  listUsersQuerySchema,
  type ListUsersQuery,
  type UpdateUserRoleInput,
  updateUserRoleSchema,
} from './users.schemas';
import { UsersService } from './users.service';

class UpdateUserRoleBodyDto {
  role!: UserRole;
}

@ApiTags('admin-users')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOkResponse({ description: 'List users for role management.' })
  list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery) {
    return this.usersService.listForAdmin(query);
  }

  @Patch(':id/role')
  @ApiBody({ type: UpdateUserRoleBodyDto })
  @ApiOkResponse({ description: 'Update user role.' })
  updateRole(
    @CurrentUser() actor: JwtAccessPayload,
    @Param('id') userId: string,
    @Body(new ZodValidationPipe(updateUserRoleSchema)) body: UpdateUserRoleInput,
  ) {
    return this.usersService.updateUserRole(actor, userId, body);
  }
}
