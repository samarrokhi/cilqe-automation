FROM node:24-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/auth/package.json packages/auth/
COPY packages/domain-primitives/package.json packages/domain-primitives/
COPY packages/generated-types/package.json packages/generated-types/
COPY packages/observability/package.json packages/observability/
COPY services/commerce/package.json services/commerce/
RUN pnpm install --frozen-lockfile --filter @cilqe/commerce...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/auth packages/auth
COPY packages/domain-primitives packages/domain-primitives
COPY packages/generated-types packages/generated-types
COPY packages/observability packages/observability
COPY services/commerce services/commerce
RUN pnpm --filter @cilqe/commerce... build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/services/commerce ./services/commerce
EXPOSE 3006
CMD ["node", "services/commerce/dist/interfaces/http/index.js"]
