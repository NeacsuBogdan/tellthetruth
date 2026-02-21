FROM node:22-alpine AS builder

WORKDIR /workspace
RUN corepack enable

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @tellthetruth/api prisma:generate
RUN pnpm --filter @tellthetruth/api build

FROM node:22-alpine AS runner

ENV NODE_ENV=production

WORKDIR /workspace
RUN corepack enable

COPY --from=builder /workspace /workspace

WORKDIR /workspace/apps/api
RUN mkdir -p uploads

EXPOSE 3000
CMD ["sh", "-c", "pnpm prisma db push --accept-data-loss --schema prisma/schema.prisma && pnpm start"]
