import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { parseEnvironment } from '../../config/env.schema';
import type { JwtAccessPayload } from '../auth.types';

@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
  private readonly env = parseEnvironment(process.env);

  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      user?: JwtAccessPayload;
    }>();

    const authorizationHeader = request.headers.authorization;
    if (!authorizationHeader || Array.isArray(authorizationHeader)) {
      return true;
    }

    const [scheme, token] = authorizationHeader.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return true;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.env.JWT_ACCESS_SECRET,
      });

      if (payload.type === 'access') {
        request.user = payload;
      }
    } catch {
      // Optional authentication ignores invalid tokens and continues as anonymous.
    }

    return true;
  }
}

