FROM node:24-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/auth/package.json packages/auth/
COPY packages/domain-primitives/package.json packages/domain-primitives/
COPY packages/generated-types/package.json packages/generated-types/
COPY packages/observability/package.json packages/observability/
COPY services/identity/package.json services/identity/
RUN pnpm install --frozen-lockfile --filter @cilqe/identity...

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/auth packages/auth
COPY packages/domain-primitives packages/domain-primitives
COPY packages/generated-types packages/generated-types
COPY packages/observability packages/observability
COPY services/identity services/identity
RUN pnpm --filter @cilqe/identity... build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/services/identity ./services/identity
EXPOSE 3002
CMD ["node", "services/identity/dist/interfaces/http/index.js"]
