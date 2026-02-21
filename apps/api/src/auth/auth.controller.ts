import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type LoginInput,
  type LogoutInput,
  type RefreshTokenInput,
  type RegisterInput,
  loginSchema,
  logoutSchema,
  refreshTokenSchema,
  registerSchema,
} from './auth.schemas';
import { AuthService } from './auth.service';

class RegisterBodyDto {
  email!: string;
  password!: string;
}

class LoginBodyDto {
  email!: string;
  password!: string;
}

class RefreshBodyDto {
  refreshToken!: string;
}

class LogoutBodyDto {
  refreshToken!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Create a user account and issue a session' })
  @ApiBody({ type: RegisterBodyDto })
  @ApiCreatedResponse({
    description: 'Account created and tokens issued.',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many attempts. Please try again later.',
  })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@Body(new ZodValidationPipe(registerSchema)) body: RegisterInput) {
    return this.authService.register(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and issue access/refresh tokens' })
  @ApiBody({ type: LoginBodyDto })
  @ApiOkResponse({
    description: 'Login successful, tokens issued.',
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid credentials.',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many attempts. Please try again later.',
  })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput) {
    return this.authService.login(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new session tokens' })
  @ApiBody({ type: RefreshBodyDto })
  @ApiOkResponse({
    description: 'Token rotation successful.',
  })
  @ApiUnauthorizedResponse({
    description: 'Refresh token is invalid or expired.',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many attempts. Please try again later.',
  })
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  refresh(@Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput) {
    return this.authService.refresh(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token and end session' })
  @ApiBody({ type: LogoutBodyDto })
  @ApiOkResponse({
    description: 'Logout successful.',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
      },
      required: ['success'],
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many attempts. Please try again later.',
  })
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  logout(@Body(new ZodValidationPipe(logoutSchema)) body: LogoutInput) {
    return this.authService.logout(body);
  }
}
