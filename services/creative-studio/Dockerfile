FROM node:24-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/auth/package.json packages/auth/
COPY packages/domain-primitives/package.json packages/domain-primitives/
COPY packages/generated-types/package.json packages/generated-types/
COPY packages/observability/package.json packages/observability/
COPY packages/temporal-contracts/package.json packages/temporal-contracts/
COPY services/creative-studio/package.json services/creative-studio/
RUN pnpm install --frozen-lockfile --filter @cilqe/creative-studio...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/auth packages/auth
COPY packages/domain-primitives packages/domain-primitives
COPY packages/generated-types packages/generated-types
COPY packages/observability packages/observability
COPY packages/temporal-contracts packages/temporal-contracts
COPY services/creative-studio services/creative-studio
RUN pnpm --filter @cilqe/creative-studio... build

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/services/creative-studio ./services/creative-studio
EXPOSE 3004
CMD ["node", "services/creative-studio/dist/interfaces/http/index.js"]
