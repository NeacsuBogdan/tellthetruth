import { Injectable, type CanActivate, type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { parseEnvironment } from '../../config/env.schema';
import type { JwtAccessPayload } from '../auth.types';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  private readonly env = parseEnvironment(process.env);

  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      user?: JwtAccessPayload;
    }>();

    const authorizationHeader = request.headers.authorization;
    if (!authorizationHeader || Array.isArray(authorizationHeader)) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Missing access token.',
      });
    }

    const [scheme, token] = authorizationHeader.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Invalid authorization header format.',
      });
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.env.JWT_ACCESS_SECRET,
      });

      if (payload.type !== 'access') {
        throw new Error('Token type mismatch');
      }

      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'Access token is invalid or expired.',
      });
    }
  }
}
