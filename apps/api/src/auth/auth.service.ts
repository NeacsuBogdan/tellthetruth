import { Injectable } from '@nestjs/common';
import type { LoginInput } from './auth.schemas';

export interface AuthLoginResponse {
  message: string;
  user: {
    email: string;
  };
}

@Injectable()
export class AuthService {
  login(input: LoginInput): AuthLoginResponse {
    return {
      message: 'Auth module scaffold ready for Stage 3.',
      user: {
        email: input.email,
      },
    };
  }
}
