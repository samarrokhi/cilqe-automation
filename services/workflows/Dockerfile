FROM node:24-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/observability/package.json packages/observability/
COPY packages/temporal-contracts/package.json packages/temporal-contracts/
COPY services/workflows/package.json services/workflows/
RUN pnpm install --frozen-lockfile --filter @cilqe/workflows...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/observability packages/observability
COPY packages/temporal-contracts packages/temporal-contracts
COPY services/workflows services/workflows
RUN pnpm --filter @cilqe/workflows... build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/services/workflows ./services/workflows
CMD ["node", "services/workflows/dist/worker.js"]
