# TellTheTruth V2

Production-focused monorepo for a location discovery and verified-review platform.

## Monorepo Layout

```text
apps/
  api/        # NestJS API (Stage 1+)
  web/        # React + Vite frontend (Stage 2+)
  ml/         # FastAPI recommender service (Stage 9+)
packages/
  shared/     # Shared contracts/types
```

## Architecture

- Frontend: React + TypeScript + Vite, TanStack Query, Zustand, Tailwind + shadcn/ui.
- API: NestJS + TypeScript, Prisma + PostgreSQL, OpenAPI, structured logging.
- ML: Python FastAPI inference service with offline implicit-ALS training and model artifacts.
- Infra: Docker Compose for local development and GitHub Actions for CI.

```mermaid
flowchart LR
  Browser[Web App]
  API[NestJS API]
  DB[(PostgreSQL)]
  ML[FastAPI ML Service]
  Files[(Local Uploads)]

  Browser -->|REST /api| API
  API -->|Prisma| DB
  API -->|ML recommendations| ML
  API -->|/uploads/*| Files
```

## Prerequisites

- Node.js 20+
- pnpm 9+
- Python 3.12+
- Docker Desktop (or compatible Docker runtime)

## Getting Started (Local)

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start the full stack (postgres + api + web + ml):

   ```bash
   pnpm docker:up
   ```

3. Open:

   - Web: `http://localhost:5173`
   - API: `http://localhost:3000/api`
   - Swagger: `http://localhost:3000/api/docs`
   - ML health: `http://localhost:8000/health`

4. Run quality commands:

   ```bash
   python -m pip install -r apps/ml/requirements.txt
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   ```

5. Stop stack when done:

   ```bash
   pnpm docker:down
   ```

## Seed Data

Reset and seed deterministic demo data:

```bash
pnpm seed
```

Seed contents:

- 5 demo locations (realistic Bucharest coordinates, categories, tags)
- 2 owners, 1 admin, 10 users
- verification settings per location (PIN enabled for some locations)
- 30 interaction events per location (views/clicks/favorites)
- 10 verified reviews created from used permit records
- moderation reports for queue coverage

Default seeded login credentials:

- password (all seeded accounts): `DemoPass1234!`
- admin: `admin@tellthetruth.demo`
- owner: `owner.one@tellthetruth.demo`
- owner: `owner.two@tellthetruth.demo`
- users: `user01@tellthetruth.demo` ... `user10@tellthetruth.demo`

Owner role approval flow:

- new registrations are created with `USER` role
- only `ADMIN` can grant/revoke `OWNER` role from `/admin` -> "User role access"
- claiming/managing locations is available only after `OWNER` role is granted

## E2E Tests (Playwright)

Install Playwright browsers once:

```bash
pnpm --filter @tellthetruth/web e2e:install
```

Run E2E suite:

```bash
pnpm e2e
```

Run in UI mode:

```bash
pnpm e2e:ui
```

Deterministic strategy:

- Playwright global setup runs `docker compose up -d postgres ml api web`
- applies schema via `prisma db push`
- runs `pnpm seed` before each E2E run
- geolocation is mocked in verify-flow E2E test

## Environment

Copy `.env.example` to `.env` and adjust values as needed.

## Security Hardening

- Request IDs are generated per request and returned in `x-request-id`.
- Consistent error format: `{ code, message, details?, requestId }`.
- Helmet enabled with CSP, frame/object restrictions, no-referrer policy.
- CORS allowlist via `CORS_ORIGIN`.
- Compression + JSON body size limits.

## Performance Notes

- Standard pagination shape across API lists.
- Tuned page bounds for safer offset pagination.
- Added stage-10 DB indexes:
  - `locations(status, created_at)`
  - `locations(owner_user_id, created_at)`
  - `reviews(status, created_at)`
  - `events(user_id, created_at)`
  - `events(session_id, created_at)`
- Web build chunk splitting configured in `apps/web/vite.config.ts`.

## CI Pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs:

- lint
- typecheck
- test
- build
- ML smoke test
- docker compose config validation

## Portfolio Evidence

Prepare environment:

```bash
pnpm docker:up
pnpm seed
```

Optional quick page screenshots (public pages):

```bash
npx playwright screenshot http://localhost:5173/ artifacts/home.png
npx playwright screenshot http://localhost:5173/locations artifacts/locations.png
npx playwright screenshot http://localhost:5173/recommendations artifacts/recommendations.png
npx playwright screenshot http://localhost:5173/auth/login artifacts/login.png
```

Recommended capture checklist:

1. Public:
   - Home (`/`)
   - Locations list (`/locations`)
   - Location details + verify wizard (`/locations/:publicId` + `/locations/:publicId/verify`)
   - Recommendations (`/recommendations`)
2. Owner (login as seeded owner):
   - Owner dashboard (`/owner`)
   - Owner locations (`/owner/locations`)
   - Owner location details/media/settings (`/owner/locations/:id`)
3. Admin (login as seeded admin):
   - Admin overview (`/admin`)
   - Moderation queue with actions (`/admin/moderation`)

## Branching

Development happens on branch `dev`.
