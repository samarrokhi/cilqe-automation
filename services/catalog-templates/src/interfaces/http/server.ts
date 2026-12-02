import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateCatalogSearchRequest,
  validateEnrichFamilyPricesRequest,
  validateHydrateCatalogFamiliesRequest,
  validateIngestRawProductsRequest,
  validateIngestTemplatesRequest,
  validateUpdateBlankTemplateRequest,
  validateUpdateRawProductFamilyRequest,
  type BlankTemplateStatus,
  type ProviderId,
  type RawProductFamilyStatus,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { GetBlankTemplateUseCase } from '../../application/use-cases/get-blank-template.use-case.js';
import { GetIngestionRunUseCase } from '../../application/use-cases/get-ingestion-run.use-case.js';
import { GetProviderCatalogUseCase } from '../../application/use-cases/get-provider-catalog.use-case.js';
import { GetRawProductFamilyUseCase } from '../../application/use-cases/get-raw-product-family.use-case.js';
import { GetRawProductRunUseCase } from '../../application/use-cases/get-raw-product-run.use-case.js';
import { HydrateCatalogFamiliesUseCase } from '../../application/use-cases/hydrate-catalog-families.use-case.js';
import { ListBlankTemplatesUseCase } from '../../application/use-cases/list-blank-templates.use-case.js';
import { ListProviderCatalogsUseCase } from '../../application/use-cases/list-provider-catalogs.use-case.js';
import { ListRawProductFamiliesUseCase } from '../../application/use-cases/list-raw-product-families.use-case.js';
import { ListTemplateRevisionsUseCase } from '../../application/use-cases/list-template-revisions.use-case.js';
import { SearchProviderCatalogUseCase } from '../../application/use-cases/search-provider-catalog.use-case.js';
import { StartFamilyPriceEnrichmentUseCase } from '../../application/use-cases/start-family-price-enrichment.use-case.js';
import { StartRawProductIngestionUseCase } from '../../application/use-cases/start-raw-product-ingestion.use-case.js';
import { StartTemplateIngestionUseCase } from '../../application/use-cases/start-template-ingestion.use-case.js';
import { UpdateBlankTemplateUseCase } from '../../application/use-cases/update-blank-template.use-case.js';
import { UpdateRawProductFamilyUseCase } from '../../application/use-cases/update-raw-product-family.use-case.js';
import type { AssetMirrorPort } from '../../domain/ports/asset-mirror.port.js';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import type { IngestionRunRepository } from '../../domain/ports/ingestion-run.repository.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import type { ProviderTemplateAdapter } from '../../domain/ports/provider-template.adapter.js';
import type {
  RawProductFamilyRepository,
  RawProductIngestionDispatcherPort,
  RawProductIngestionRunRepository,
} from '../../domain/ports/raw-product-family.repository.js';
import type { TemplateIngestionDispatcherPort } from '../../domain/ports/template-ingestion.dispatcher.js';
import { GelatoCatalogAdapter } from '../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';
import { GelatoTemplateAdapter } from '../../infrastructure/adapters/gelato/gelato-template.adapter.js';
import { MinioAssetMirrorAdapter } from '../../infrastructure/adapters/storage/minio-asset-mirror.adapter.js';
import { MockAssetMirrorAdapter } from '../../infrastructure/adapters/storage/mock-asset-mirror.adapter.js';
import { InMemoryIngestionRunRepository } from '../../infrastructure/persistence/in-memory-blank-template.repository.js';
import {
  InMemoryRawProductFamilyRepository,
  InMemoryRawProductIngestionRunRepository,
} from '../../infrastructure/persistence/in-memory-raw-product-family.repository.js';
import {
  createCatalogRawProductActivities,
  createCatalogTemplateIngestionActivities,
} from '../temporal/catalog-ingestion.activities.js';
import {
  InProcessIngestionDispatcher,
  InProcessRawProductIngestionDispatcher,
} from '../temporal/in-process-ingestion.dispatcher.js';

export interface CatalogAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildServerDeps {
  readonly repository: BlankTemplateRepository;
  readonly runRepository?: IngestionRunRepository;
  readonly dispatcher?: TemplateIngestionDispatcherPort;
  readonly rawProductFamilyRepository?: RawProductFamilyRepository;
  readonly rawProductRunRepository?: RawProductIngestionRunRepository;
  readonly rawProductDispatcher?: RawProductIngestionDispatcherPort;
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
const VALID_RAW_FAMILY_STATUSES = new Set<RawProductFamilyStatus>([
  'IMPORTED',
  'SHORTLISTED',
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

  const rawProductFamilyRepository =
    deps.rawProductFamilyRepository ?? new InMemoryRawProductFamilyRepository();
  const rawProductRunRepository =
    deps.rawProductRunRepository ?? new InMemoryRawProductIngestionRunRepository();
  const catalogAdapters =
    deps.catalogAdapters ??
    new Map<ProviderId, ProviderCatalogAdapter>([
      ['gelato', new GelatoCatalogAdapter({ mode: catalogProviderConfig.mode })],
    ]);
  let rawProductDispatcher = deps.rawProductDispatcher;
  if (!rawProductDispatcher) {
    const rawActivities = createCatalogRawProductActivities({
      catalogAdapters,
      familyRepository: rawProductFamilyRepository,
      runRepository: rawProductRunRepository,
    });
    rawProductDispatcher = new InProcessRawProductIngestionDispatcher(rawActivities);
  }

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
  const startRawIngestion = new StartRawProductIngestionUseCase(
    rawProductRunRepository,
    rawProductDispatcher,
  );
  const startPriceEnrichment = new StartFamilyPriceEnrichmentUseCase(
    rawProductFamilyRepository,
    rawProductRunRepository,
    rawProductDispatcher,
  );
  const getRawRun = new GetRawProductRunUseCase(rawProductRunRepository);
  const listRawFamilies = new ListRawProductFamiliesUseCase(rawProductFamilyRepository);
  const getRawFamily = new GetRawProductFamilyUseCase(rawProductFamilyRepository);
  const updateRawFamily = new UpdateRawProductFamilyUseCase(rawProductFamilyRepository);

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

  app.post<{ Params: { provider: string } }>(
    '/v1/providers/:provider/ingest-raw-products',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateIngestRawProductsRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed IngestRawProductsRequest schema validation.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await startRawIngestion.execute({
        provider,
        mode: validation.data.mode,
        requestedBy: request.actor?.sub ?? 'unknown',
        ...(validation.data.catalogUid !== undefined
          ? { catalogUid: validation.data.catalogUid }
          : {}),
        ...(validation.data.attributeFilters !== undefined
          ? { attributeFilters: validation.data.attributeFilters }
          : {}),
        ...(validation.data.limit !== undefined ? { limit: validation.data.limit } : {}),
        ...(validation.data.offset !== undefined
          ? { offset: validation.data.offset }
          : {}),
        ...(validation.data.productUids !== undefined
          ? { productUids: validation.data.productUids }
          : {}),
        ...(validation.data.country !== undefined
          ? { country: validation.data.country }
          : {}),
        ...(validation.data.currency !== undefined
          ? { currency: validation.data.currency }
          : {}),
        ...(validation.data.fetchBasePrice !== undefined
          ? { fetchBasePrice: validation.data.fetchBasePrice }
          : {}),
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
    '/v1/raw-product-runs/:runId',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getRawRun.execute(request.params.runId);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{
    Querystring: {
      provider?: string;
      catalogUid?: string;
      status?: string;
      search?: string;
      limit?: string;
      offset?: string;
    };
  }>(
    '/v1/raw-product-families',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const rawProvider = request.query.provider?.trim().toLowerCase();
      const rawStatus = request.query.status?.trim().toUpperCase();
      const rawCatalogUid = request.query.catalogUid?.trim();
      const rawSearch = request.query.search?.trim();

      let parsedLimit = 50;
      if (request.query.limit !== undefined && request.query.limit.trim() !== '') {
        parsedLimit = Number(request.query.limit);
        if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
          return reply.status(400).send({
            code: 'INVALID_FILTER',
            message: 'limit must be an integer between 1 and 100.',
          });
        }
      }

      let parsedOffset = 0;
      if (request.query.offset !== undefined && request.query.offset.trim() !== '') {
        parsedOffset = Number(request.query.offset);
        if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
          return reply.status(400).send({
            code: 'INVALID_FILTER',
            message: 'offset must be a non-negative integer.',
          });
        }
      }

      if (rawProvider && !VALID_PROVIDERS.has(rawProvider as ProviderId)) {
        return reply.status(400).send({
          code: 'INVALID_FILTER',
          message: `Unsupported provider filter: ${rawProvider}`,
        });
      }
      if (
        rawStatus &&
        !VALID_RAW_FAMILY_STATUSES.has(rawStatus as RawProductFamilyStatus)
      ) {
        return reply.status(400).send({
          code: 'INVALID_FILTER',
          message: `Unsupported status filter: ${rawStatus}`,
        });
      }

      const page = await listRawFamilies.execute({
        ...(rawProvider ? { provider: rawProvider as ProviderId } : {}),
        ...(rawCatalogUid ? { catalogUid: rawCatalogUid } : {}),
        ...(rawStatus ? { status: rawStatus as RawProductFamilyStatus } : {}),
        ...(rawSearch ? { search: rawSearch } : {}),
        limit: parsedLimit,
        offset: parsedOffset,
      });
      return reply.status(200).send(page);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/raw-product-families/:id',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getRawFamily.execute(request.params.id);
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
    '/v1/raw-product-families/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateRawProductFamilyRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateRawProductFamilyRequest schema validation.',
        });
      }

      const result = await updateRawFamily.execute({
        ...validation.data,
        id: request.params.id,
        isAdmin: request.actor?.roles.includes('admin') ?? false,
      });

      if (!result.ok) {
        const status =
          result.error.code === 'FORBIDDEN_ARCHIVE'
            ? 403
            : result.error.code === 'FAMILY_NOT_FOUND'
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

  app.post<{ Params: { id: string } }>(
    '/v1/raw-product-families/:id/enrich-prices',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateEnrichFamilyPricesRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed EnrichFamilyPricesRequest schema validation.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await startPriceEnrichment.execute({
        familyId: request.params.id,
        country: validation.data.country,
        currency: validation.data.currency,
        ...(validation.data.variantProductUids !== undefined
          ? { variantProductUids: validation.data.variantProductUids }
          : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        requestedBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'FAMILY_NOT_FOUND'
            ? 404
            : result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
              ? 409
              : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(202).send(result.value);
    },
  );

  return app;
}
