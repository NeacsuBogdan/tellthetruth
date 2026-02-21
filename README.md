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

## Screenshot Guidance

Portfolio capture checklist (manual):

1. Start stack: `pnpm docker:up`
2. Public:
   - Home (`/`)
   - Locations list (`/locations`)
   - Location details + verify entry (`/locations/:publicId`)
   - Recommendations (`/recommendations`)
3. Owner:
   - Dashboard (`/owner`)
   - Owner locations list (`/owner/locations`)
   - Owner location details (`/owner/locations/:id`)
4. Admin:
   - Overview (`/admin`)
   - Moderation queue (`/admin/moderation`)

## Branching

Development happens on branch `dev`.
