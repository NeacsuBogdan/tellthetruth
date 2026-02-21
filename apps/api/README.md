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

## Stage 4 location + media endpoints

- Public:
  - `GET /api/locations`
  - `GET /api/locations/:publicId`
- Owner/Admin:
  - `GET /api/owner/locations`
  - `POST /api/owner/locations`
  - `GET /api/owner/locations/:id`
  - `PATCH /api/owner/locations/:id`
  - `DELETE /api/owner/locations/:id`
  - `POST /api/owner/locations/claim`
  - `POST /api/owner/locations/:id/media` (multipart)
  - `DELETE /api/owner/locations/:id/media/:mediaId`

Media storage:

- Stored on local disk under `apps/api/uploads`
- URL format persisted in DB: `/uploads/<filename>`
- File restrictions: jpeg/png/webp, max 10MB, magic-bytes validation

## Stage 5 verification endpoints

- User verification:
  - `POST /api/verification/challenge`
  - `POST /api/verification/permit`
- Owner PIN settings:
  - `GET /api/owner/locations/:id/verification-settings`
  - `PATCH /api/owner/locations/:id/verification-settings`
  - `POST /api/owner/locations/:id/verification-settings/rotate-pin`

Verification logic:

- Haversine distance check
- configurable distance threshold + PIN fallback threshold
- one-time challenge and one-time review permit issuance

## Commands

```bash
pnpm --filter @tellthetruth/api prisma:generate
pnpm --filter @tellthetruth/api dev
pnpm --filter @tellthetruth/api test
```
