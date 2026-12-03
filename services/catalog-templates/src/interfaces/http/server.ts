import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateCatalogFamilyVariantsRequest,
  validateCatalogSearchRequest,
  validateCatalogVariantPricesRequest,
  validateHydrateCatalogFamiliesRequest,
  validateIngestTemplatesRequest,
  validateUpdateBlankTemplateRequest,
  type BlankTemplateStatus,
  type ProviderId,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { GetBlankTemplateUseCase } from '../../application/use-cases/get-blank-template.use-case.js';
import { GetCatalogFamilyVariantsUseCase } from '../../application/use-cases/get-catalog-family-variants.use-case.js';
import { GetIngestionRunUseCase } from '../../application/use-cases/get-ingestion-run.use-case.js';
import { GetProviderCatalogUseCase } from '../../application/use-cases/get-provider-catalog.use-case.js';
import { GetProviderVariantPricesUseCase } from '../../application/use-cases/get-provider-variant-prices.use-case.js';
import { HydrateCatalogFamiliesUseCase } from '../../application/use-cases/hydrate-catalog-families.use-case.js';
import { ListBlankTemplatesUseCase } from '../../application/use-cases/list-blank-templates.use-case.js';
import { ListProviderCatalogsUseCase } from '../../application/use-cases/list-provider-catalogs.use-case.js';
import { ListTemplateRevisionsUseCase } from '../../application/use-cases/list-template-revisions.use-case.js';
import { SearchProviderCatalogUseCase } from '../../application/use-cases/search-provider-catalog.use-case.js';
import { StartTemplateIngestionUseCase } from '../../application/use-cases/start-template-ingestion.use-case.js';
import { UpdateBlankTemplateUseCase } from '../../application/use-cases/update-blank-template.use-case.js';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import type { ProviderTemplateAdapter } from '../../domain/ports/provider-template.adapter.js';
import type { TemplateIngestionDispatcherPort } from '../../domain/ports/template-ingestion.dispatcher.js';
import { GelatoCatalogAdapter } from '../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { GelatoTemplateAdapter } from '../../infrastructure/adapters/gelato/gelato-template.adapter.js';
import { MinioAssetMirrorAdapter } from '../../infrastructure/adapters/storage/minio-asset-mirror.adapter.js';
import { MockAssetMirrorAdapter } from '../../infrastructure/adapters/storage/mock-asset-mirror.adapter.js';
import { InMemoryIngestionRunRepository } from '../../infrastructure/persistence/in-memory-blank-template.repository.js';
import { createCatalogTemplateIngestionActivities } from '../temporal/catalog-ingestion.activities.js';
import { InProcessIngestionDispatcher } from '../temporal/in-process-ingestion.dispatcher.js';

export interface CatalogAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildServerDeps {
  readonly repository: BlankTemplateRepository;
  readonly runRepository?: IngestionRunRepository;
  readonly dispatcher?: TemplateIngestionDispatcherPort;
  readonly catalogAdapters?: ReadonlyMap<ProviderId, ProviderCatalogAdapter>;
  readonly auth?: CatalogAuthConfig;
}

const VALID_PROVIDERS = new Set<ProviderId>(['gelato']);
const VALID_STATUSES = new Set<BlankTemplateStatus>([
  'DRAFT',
  'ACTIVE',
  'NEEDS_REVIEW',
  'ARCHIVED',
]);

export function buildServer(deps: BuildServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();
  const catalogProviderConfig = resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE');

  const runRepository = deps.runRepository ?? new InMemoryIngestionRunRepository();
  let dispatcher = deps.dispatcher;
  if (!dispatcher) {
    const adapters = new Map<ProviderId, ProviderTemplateAdapter>([
      ['gelato', new GelatoTemplateAdapter({ mode: catalogProviderConfig.mode })],
    ]);
    const assetMirror: AssetMirrorPort =
      catalogProviderConfig.mode === 'mock'
        ? new MockAssetMirrorAdapter()
        : new MinioAssetMirrorAdapter();
    const activities = createCatalogTemplateIngestionActivities({
      adapters,
      assetMirror,
      templateRepository: deps.repository,
      runRepository,
    });
    dispatcher = new InProcessIngestionDispatcher(activities);
  }

  const catalogAdapters =
    deps.catalogAdapters ??
    new Map<ProviderId, ProviderCatalogAdapter>([
      ['gelato', new GelatoCatalogAdapter({ mode: catalogProviderConfig.mode })],
    ]);

  const startIngestion = new StartTemplateIngestionUseCase(runRepository, dispatcher);
  const getIngestionRun = new GetIngestionRunUseCase(runRepository);
  const listTemplates = new ListBlankTemplatesUseCase(deps.repository);
  const getTemplate = new GetBlankTemplateUseCase(deps.repository);
  const updateTemplate = new UpdateBlankTemplateUseCase(deps.repository);
  const listRevisions = new ListTemplateRevisionsUseCase(deps.repository);

  const listProviderCatalogs = new ListProviderCatalogsUseCase(catalogAdapters);
  const getProviderCatalog = new GetProviderCatalogUseCase(catalogAdapters);
  const searchProviderCatalog = new SearchProviderCatalogUseCase(catalogAdapters);
  const hydrateCatalogFamilies = new HydrateCatalogFamiliesUseCase(catalogAdapters);
  const getCatalogFamilyVariants = new GetCatalogFamilyVariantsUseCase(catalogAdapters);
  const getProviderVariantPrices = new GetProviderVariantPricesUseCase(catalogAdapters);

  const publicKeyPem = deps.auth?.publicKeyPem ?? process.env.INTERNAL_JWT_PUBLIC_KEY;
  const jwksUrl = deps.auth?.jwksUrl ?? process.env.INTERNAL_JWT_JWKS_URL;
  const allowMockKey = deps.auth?.allowMockKey ?? providerConfig.mode === 'mock';

  const baseAuthConfig = {
    issuer: DEFAULT_JWT_ISSUER,
    audience: DEFAULT_JWT_AUDIENCE,
    allowMockKey,
    ...(publicKeyPem !== undefined ? { publicKeyPem } : {}),
    ...(jwksUrl !== undefined ? { jwksUrl } : {}),
  };

  const viewerOrAboveGuard = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['viewer', 'operator', 'admin'],
  });
  const operatorOrAdminGuard = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['operator', 'admin'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'catalog-templates',
  }));

  app.post<{ Params: { provider: string } }>(
    '/v1/providers/:provider/ingest-templates',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }

      const validation = validateIngestTemplatesRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed IngestTemplatesRequest schema validation.',
        });
      }

      const overwriteOverrides = validation.data.overwritePlacementOverrides ?? false;
      const isAdmin = request.actor?.roles.includes('admin') ?? false;
      if (overwriteOverrides && !isAdmin) {
        return reply.status(403).send({
          code: 'FORBIDDEN_OVERRIDE_FLAG',
          message: 'Only admin operators may pass overwritePlacementOverrides=true.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await startIngestion.execute({
        provider,
        templateIds: validation.data.templateIds,
        overwritePlacementOverrides: overwriteOverrides,
        requestedBy: request.actor?.sub ?? 'unknown',
        ...(validation.data.country !== undefined ? { country: validation.data.country } : {}),
        ...(validation.data.currency !== undefined ? { currency: validation.data.currency } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
      });

      if (!result.ok) {
        const status = result.error.code === 'IDEMPOTENCY_KEY_CONFLICT' ? 409 : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(202).send(result.value);
    },
  );

  app.get<{ Params: { runId: string } }>(
    '/v1/ingestion-runs/:runId',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getIngestionRun.execute(request.params.runId);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Querystring: { provider?: string; status?: string } }>(
    '/v1/blank-templates',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const rawProvider = request.query.provider?.trim().toLowerCase();
      const rawStatus = request.query.status?.trim().toUpperCase();

      if (rawProvider && !VALID_PROVIDERS.has(rawProvider as ProviderId)) {
        return reply.status(400).send({
          code: 'INVALID_FILTER',
          message: `Unsupported provider filter: ${rawProvider}`,
        });
      }
      if (rawStatus && !VALID_STATUSES.has(rawStatus as BlankTemplateStatus)) {
        return reply.status(400).send({
          code: 'INVALID_FILTER',
          message: `Unsupported status filter: ${rawStatus}`,
        });
      }

      const items = await listTemplates.execute({
        ...(rawProvider ? { provider: rawProvider as ProviderId } : {}),
        ...(rawStatus ? { status: rawStatus as BlankTemplateStatus } : {}),
      });
      return reply.status(200).send({ items });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/blank-templates/:id',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getTemplate.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/v1/blank-templates/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateBlankTemplateRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateBlankTemplateRequest schema validation.',
        });
      }

      const result = await updateTemplate.execute({
        ...validation.data,
        id: request.params.id,
        actorId: request.actor?.sub ?? 'unknown',
        isAdmin: request.actor?.roles.includes('admin') ?? false,
      });

      if (!result.ok) {
        const status =
          result.error.code === 'FORBIDDEN_ARCHIVE'
            ? 403
            : result.error.code === 'TEMPLATE_NOT_FOUND'
              ? 404
              : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/blank-templates/:id/revisions',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await listRevisions.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send({ items: result.value });
    },
  );

  app.get<{ Params: { provider: string } }>(
    '/v1/providers/:provider/catalogs',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const result = await listProviderCatalogs.execute(provider);
      if (!result.ok) {
        return reply.status(400).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send({ items: result.value });
    },
  );

  app.get<{ Params: { provider: string; catalogUid: string } }>(
    '/v1/providers/:provider/catalogs/:catalogUid',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const result = await getProviderCatalog.execute(
        provider,
        request.params.catalogUid,
      );
      if (!result.ok) {
        const status =
          result.error.code === 'PROVIDER_CATALOG_NOT_FOUND' ||
          result.error.code === 'PROVIDER_PRODUCT_NOT_FOUND'
            ? 404
            : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string; catalogUid: string } }>(
    '/v1/providers/:provider/catalogs/:catalogUid/search',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateCatalogSearchRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CatalogSearchRequest schema validation.',
        });
      }

      const result = await searchProviderCatalog.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        const status =
          result.error.code === 'PROVIDER_CATALOG_NOT_FOUND' ||
          result.error.code === 'PROVIDER_PRODUCT_NOT_FOUND'
            ? 404
            : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string; catalogUid: string } }>(
    '/v1/providers/:provider/catalogs/:catalogUid/hydrate-families',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateHydrateCatalogFamiliesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message:
            'Request body failed HydrateCatalogFamiliesRequest schema validation.',
        });
      }

      const result = await hydrateCatalogFamilies.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        const status =
          result.error.code === 'PROVIDER_CATALOG_NOT_FOUND' ||
          result.error.code === 'PROVIDER_PRODUCT_NOT_FOUND'
            ? 404
            : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string; catalogUid: string } }>(
    '/v1/providers/:provider/catalogs/:catalogUid/family-variants',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateCatalogFamilyVariantsRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message:
            'Request body failed CatalogFamilyVariantsRequest schema validation.',
        });
      }

      const result = await getCatalogFamilyVariants.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        const status =
          result.error.code === 'PROVIDER_CATALOG_NOT_FOUND' ||
          result.error.code === 'PROVIDER_FAMILY_NOT_FOUND'
            ? 404
            : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string } }>(
    '/v1/providers/:provider/prices',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateCatalogVariantPricesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CatalogVariantPricesRequest schema validation.',
        });
      }

      const result = await getProviderVariantPrices.execute(provider, validation.data);
      if (!result.ok) {
        const status =
          result.error.code === 'PROVIDER_RATE_LIMITED' ||
          result.error.code === 'PROVIDER_UPSTREAM_ERROR' ||
          result.error.code === 'PROVIDER_NETWORK_ERROR'
            ? 503
            : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  return app;
}
