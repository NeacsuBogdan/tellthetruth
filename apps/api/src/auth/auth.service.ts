import { randomUUID, createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { type User, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { parseEnvironment } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginInput, LogoutInput, RefreshTokenInput, RegisterInput } from './auth.schemas';
import { isWeakPassword } from './password-policy';
import type { AuthSessionResponse, AuthUser, JwtAccessPayload, JwtRefreshPayload } from './auth.types';

const toAuthUser = (user: Pick<User, 'id' | 'email' | 'role'>): AuthUser => ({
  id: user.id,
  email: user.email,
  role: user.role,
});

const hashRefreshToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const parseDurationToMs = (value: string): number => {
  const normalized = value.trim().toLowerCase();
  const match = /^(\d+)(ms|s|m|h|d)$/.exec(normalized);

  if (!match) {
    throw new Error(`Unsupported JWT duration value "${value}". Use formats like 15m or 30d.`);
  }

  const amount = Number(match[1]);
  const unit = match[2] as keyof typeof unitMs;

  const unitMs: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };

  return amount * unitMs[unit]!;
};

@Injectable()
export class AuthService {
  private readonly env = parseEnvironment(process.env);
  private readonly accessTtlSeconds = Math.floor(parseDurationToMs(this.env.JWT_ACCESS_TTL) / 1000);
  private readonly refreshTtlMs = parseDurationToMs(this.env.JWT_REFRESH_TTL);
  private readonly refreshTtlSeconds = Math.floor(this.refreshTtlMs / 1000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(input: RegisterInput): Promise<AuthSessionResponse> {
    this.ensurePasswordPolicy(input.password);

    const email = input.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_USED',
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await argon2.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.USER,
      },
    });

    return this.createSession(user);
  }

  async login(input: LoginInput): Promise<AuthSessionResponse> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const isValidPassword = await argon2.verify(user.passwordHash, input.password);
    if (!isValidPassword) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    return this.createSession(user);
  }

  async refresh(input: RefreshTokenInput): Promise<AuthSessionResponse> {
    const payload = await this.verifyRefreshToken(input.refreshToken);
    const tokenHash = hashRefreshToken(input.refreshToken);

    const existingToken = await this.prisma.refreshToken.findUnique({
      where: {
        tokenHash,
      },
    });

    if (!existingToken || existingToken.revokedAt || existingToken.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }

    if (existingToken.userId !== payload.sub) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (revoked.count === 0) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: {
        id: payload.sub,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }

    return this.createSession(user);
  }

  async logout(input: LogoutInput): Promise<{ success: true }> {
    const tokenHash = hashRefreshToken(input.refreshToken);

    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    return { success: true };
  }

  private async createSession(user: Pick<User, 'id' | 'email' | 'role'>): Promise<AuthSessionResponse> {
    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    };
    const refreshPayload: JwtRefreshPayload = {
      sub: user.id,
      type: 'refresh',
      jti: randomUUID(),
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.env.JWT_ACCESS_SECRET,
        expiresIn: this.accessTtlSeconds,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.env.JWT_REFRESH_SECRET,
        expiresIn: this.refreshTtlSeconds,
      }),
    ]);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashRefreshToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
      },
    });

    return {
      accessToken,
      refreshToken,
      user: toAuthUser(user),
    };
  }

  private async verifyRefreshToken(refreshToken: string): Promise<JwtRefreshPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(refreshToken, {
        secret: this.env.JWT_REFRESH_SECRET,
      });

      if (payload.type !== 'refresh') {
        throw new Error('Token type mismatch');
      }

      return payload;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }
  }

  private ensurePasswordPolicy(password: string): void {
    if (isWeakPassword(password)) {
      throw new BadRequestException({
        code: 'WEAK_PASSWORD',
        message: 'Password is too common. Please choose a stronger password.',
      });
    }
  }
}
