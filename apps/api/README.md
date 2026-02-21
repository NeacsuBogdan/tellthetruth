# API App

NestJS API foundation with Prisma, Zod validation pipe, Swagger docs, and staged modules.

## Stage 3 auth endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`

Auth includes:

- argon2 password hashing + weak password blocklist
- JWT access/refresh tokens
- refresh token rotation with hashed token persistence (`refresh_tokens`)
- auth endpoint rate limiting via `@nestjs/throttler`

## Commands

```bash
pnpm --filter @tellthetruth/api prisma:generate
pnpm --filter @tellthetruth/api dev
pnpm --filter @tellthetruth/api test
```
