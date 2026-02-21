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
- ML: Python FastAPI service with offline training + online inference.
- Infra: Docker Compose for local development and GitHub Actions for CI.

## Stage 0 Scope

- Workspace bootstrap with `pnpm`.
- Shared base config:
  - TypeScript base config
  - ESLint flat config
  - Prettier and EditorConfig
- Initial directory structure for all apps/packages.
- Local Docker Compose with PostgreSQL only.
- CI skeleton workflow for lint/typecheck/test/build + ML smoke placeholder.

## Prerequisites

- Node.js 20+
- pnpm 9+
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
