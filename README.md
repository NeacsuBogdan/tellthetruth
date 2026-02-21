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

## Current Scope

- Public/owner/admin web areas with verified review flows.
- API modules for auth, locations/media, verification permits, reviews, moderation, analytics, events.
- Recommendation endpoint in API with ML-first strategy and resilient fallback scoring.
- ML service with train + inference + reload model endpoints.

## Prerequisites

- Node.js 20+
- pnpm 9+
- Python 3.12+
- Docker Desktop (or compatible Docker runtime)

## Getting Started

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

3. Run baseline quality commands:

   ```bash
   python -m pip install -r apps/ml/requirements.txt
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   ```

4. Stop PostgreSQL when done:

   ```bash
   docker compose down
   ```

## Environment

Copy `.env.example` to `.env` and adjust values as needed.

## Branching

Development happens on branch `dev`.
