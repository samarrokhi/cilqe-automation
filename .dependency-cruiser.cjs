/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies undermine bounded contexts and clean layering.',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'domain-no-outer-layers',
      severity: 'error',
      comment: 'Clean Architecture: domain/ must not depend on application/, infrastructure/, or interfaces/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/domain/',
      },
      to: {
        path: '(?:^|/)services/[^/]+/src/(application|infrastructure|interfaces)/',
      },
    },
    {
      name: 'domain-no-io-or-frameworks',
      severity: 'error',
      comment: 'Clean Architecture: domain/ must remain pure TypeScript with zero I/O or framework dependencies.',
      from: {
        path: '(?:^|/)services/[^/]+/src/domain/',
      },
      to: {
        path: '(?:^(?:node:)?(fs|http|https|net|tls|dns|child_process|dgram)(?:/|$)|node_modules/(?:fastify|drizzle-orm|pg|@temporalio|@shopify|@slack|@aws-sdk|@google/genai|sharp|better-auth|jose))',
      },
    },
    {
      name: 'application-no-infra-or-interfaces',
      severity: 'error',
      comment: 'Clean Architecture: application/ may only depend on domain/ and shared primitives, never infrastructure/ or interfaces/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/application/',
      },
      to: {
        path: '(?:(?:^|/)services/[^/]+/src/(infrastructure|interfaces)/|node_modules/(?:fastify|drizzle-orm|pg|@shopify|@slack|@aws-sdk|@google/genai|sharp|better-auth|jose))',
      },
    },
    {
      name: 'no-cross-service-imports',
      severity: 'error',
      comment: 'DDD Bounded Contexts: services must not directly import from other services.',
      from: {
        path: '(?:^|/)services/([^/]+)/',
      },
      to: {
        path: '(?:^|/)services/(?!$1/)[^/]+/',
      },
    },
    {
      name: 'dashboard-no-service-imports',
      severity: 'error',
      comment: 'Frontend dashboard must communicate via contracts/generated-types, never direct service imports.',
      from: {
        path: '(?:^|/)apps/dashboard/',
      },
      to: {
        path: '(?:^|/)services/',
      },
    },
    {
      name: 'dashboard-no-db-or-provider-sdks',
      severity: 'error',
      comment: 'Frontend dashboard must not import database drivers or third-party provider SDKs directly.',
      from: {
        path: '(?:^|/)apps/dashboard/',
      },
      to: {
        path: '(?:node_modules/(?:drizzle-orm|pg|better-auth|@shopify|@slack|@aws-sdk|@google/genai|sharp)|^(?:drizzle-orm|pg|better-auth|@shopify|@slack|@aws-sdk|@google/genai|sharp)(?:/|$))',
      },
    },
    {
      name: 'acl-isolation',
      severity: 'error',
      comment: 'Third-party provider SDKs must remain strictly isolated behind infrastructure/adapters/ ACLs.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/[^/]+/src/infrastructure/adapters/|(?:^|/)__tests__/|\\.test\\.ts$',
      },
      to: {
        path: '(?:node_modules/(?:@shopify|@slack|@aws-sdk|@google/genai|sharp|better-auth)|^(?:@shopify|@slack|@aws-sdk|@google/genai|sharp|better-auth)(?:/|$))',
      },
    },
    {
      name: 'better-auth-acl-only',
      severity: 'error',
      comment: 'better-auth must remain strictly isolated within identity adapters/better-auth/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/identity/src/infrastructure/adapters/better-auth/|(?:^|/)__tests__/|\\.test\\.ts$',
      },
      to: {
        path: '(?:node_modules/better-auth|^better-auth(?:/|$))',
      },
    },
    {
      name: 'genai-acl-only',
      severity: 'error',
      comment: '@google/genai must remain strictly isolated within infrastructure/adapters/gemini/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/[^/]+/src/infrastructure/adapters/gemini/|(?:^|/)__tests__/|\\.test\\.ts$',
      },
      to: {
        path: '(?:node_modules/@google/genai|^@google/genai(?:/|$))',
      },
    },
    {
      name: 'storage-acl-only',
      severity: 'error',
      comment: '@aws-sdk/* must remain strictly isolated within infrastructure/adapters/storage/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/[^/]+/src/infrastructure/adapters/storage/|(?:^|/)__tests__/|\\.test\\.ts$',
      },
      to: {
        path: '(?:node_modules/@aws-sdk|^@aws-sdk(?:/|$))',
      },
    },
    {
      name: 'sharp-acl-only',
      severity: 'error',
      comment: 'sharp must remain strictly isolated within infrastructure/adapters/imaging/ or gemini/.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/[^/]+/src/infrastructure/adapters/(?:imaging|gemini)/|(?:^|/)__tests__/|\\.test\\.ts$',
      },
      to: {
        path: '(?:node_modules/sharp|^sharp(?:/|$))',
      },
    },
    {
      name: 'workflows-deterministic-isolation',
      severity: 'error',
      comment: 'Temporal workflows run in a deterministic isolate and must not import Node I/O, DB drivers, or external SDKs.',
      from: {
        path: '(?:^|/)services/workflows/src/workflows/',
      },
      to: {
        path: '(?:^(?:node:)?(fs|http|https|net|tls|dns|child_process|dgram|crypto)(?:/|$)|node_modules/(?:drizzle-orm|pg|fastify|better-auth|@shopify|@slack|@aws-sdk|@google/genai|sharp)|^(?:drizzle-orm|pg|fastify|better-auth|@shopify|@slack|@aws-sdk|@google/genai|sharp)(?:/|$))',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: {
      path: '(?:dist|\\.next|\\.turbo|coverage)',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.base.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'default'],
      mainFields: ['types', 'module', 'main'],
    },
  },
};
