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
        path: '(?:^node:(fs|http|https|net|tls|dns|child_process|dgram)|node_modules/(?:fastify|drizzle-orm|pg|@temporalio|@shopify|@slack|@aws-sdk|@google/genai|sharp))',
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
        path: '(?:(?:^|/)services/[^/]+/src/(infrastructure|interfaces)/|node_modules/(?:fastify|drizzle-orm|pg|@shopify|@slack|@aws-sdk|@google/genai|sharp))',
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
      name: 'acl-isolation',
      severity: 'error',
      comment: 'Third-party provider SDKs must remain strictly isolated behind infrastructure/adapters/ ACLs.',
      from: {
        path: '(?:^|/)services/[^/]+/src/',
        pathNot: '(?:^|/)services/[^/]+/src/infrastructure/adapters/',
      },
      to: {
        path: '(?:node_modules/(?:@shopify|@slack|@aws-sdk|@google/genai|sharp)|^(?:@shopify|@slack|@aws-sdk|@google/genai|sharp)(?:/|$))',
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
