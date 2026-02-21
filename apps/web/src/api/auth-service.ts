import { apiRequest } from './client';

export type AuthRole = 'USER' | 'OWNER' | 'ADMIN';

export interface AuthSessionPayload {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    role: AuthRole;
  };
}

export interface RegisterInput {
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RefreshInput {
  refreshToken: string;
}

export interface LogoutInput {
  refreshToken: string;
}

export const register = (input: RegisterInput): Promise<AuthSessionPayload> =>
  apiRequest<AuthSessionPayload>('auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const login = (input: LoginInput): Promise<AuthSessionPayload> =>
  apiRequest<AuthSessionPayload>('auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const refreshSession = (input: RefreshInput): Promise<AuthSessionPayload> =>
  apiRequest<AuthSessionPayload>('auth/refresh', {
    method: 'POST',
    body: JSON.stringify(input),
  });

export const logout = (input: LogoutInput): Promise<{ success: true }> =>
  apiRequest<{ success: true }>('auth/logout', {
    method: 'POST',
    body: JSON.stringify(input),
  });
