import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JwtAccessPayload } from '../auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtAccessPayload => {
    const request = context.switchToHttp().getRequest<{ user: JwtAccessPayload }>();
    return request.user;
  },
);
