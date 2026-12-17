import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateCatalogFamilyPrintZonesRequest,
  validateCatalogFamilyVariantsRequest,
  validateCatalogSearchRequest,
  validateCatalogVariantPricesRequest,
  validateHydrateCatalogFamiliesRequest,
  validateResolveSupplierProductRequest,
  type ProviderId,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { GetCatalogFamilyPrintZonesUseCase } from '../../application/use-cases/get-catalog-family-print-zones.use-case.js';
import { GetCatalogFamilyVariantsUseCase } from '../../application/use-cases/get-catalog-family-variants.use-case.js';
import { GetProviderCatalogUseCase } from '../../application/use-cases/get-provider-catalog.use-case.js';
import { GetProviderVariantPricesUseCase } from '../../application/use-cases/get-provider-variant-prices.use-case.js';
import { HydrateCatalogFamiliesUseCase } from '../../application/use-cases/hydrate-catalog-families.use-case.js';
import { ListProviderCatalogsUseCase } from '../../application/use-cases/list-provider-catalogs.use-case.js';
import { ResolveProviderProductUseCase } from '../../application/use-cases/resolve-provider-product.use-case.js';
import { SearchProviderCatalogUseCase } from '../../application/use-cases/search-provider-catalog.use-case.js';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';
import { GelatoCatalogAdapter } from '../../infrastructure/adapters/gelato/gelato-catalog.adapter.js';

export interface CatalogAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildServerDeps {
  readonly catalogAdapters?: ReadonlyMap<ProviderId, ProviderCatalogAdapter>;
  readonly auth?: CatalogAuthConfig;
}

const VALID_PROVIDERS = new Set<ProviderId>(['gelato']);

function resolveCatalogErrorStatus(code: string): number {
  if (
    code === 'PROVIDER_CATALOG_NOT_FOUND' ||
    code === 'PROVIDER_PRODUCT_NOT_FOUND' ||
    code === 'PROVIDER_FAMILY_NOT_FOUND'
  ) {
    return 404;
  }
  if (
    code === 'PROVIDER_RATE_LIMITED' ||
    code === 'PROVIDER_UPSTREAM_ERROR' ||
    code === 'PROVIDER_NETWORK_ERROR'
  ) {
    return 503;
  }
  return 400;
}

export function buildServer(deps: BuildServerDeps = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();
  const catalogProviderConfig = resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE');

  const catalogAdapters =
    deps.catalogAdapters ??
    new Map<ProviderId, ProviderCatalogAdapter>([
      ['gelato', new GelatoCatalogAdapter({ mode: catalogProviderConfig.mode })],
    ]);

  const listProviderCatalogs = new ListProviderCatalogsUseCase(catalogAdapters);
  const getProviderCatalog = new GetProviderCatalogUseCase(catalogAdapters);
  const searchProviderCatalog = new SearchProviderCatalogUseCase(catalogAdapters);
  const hydrateCatalogFamilies = new HydrateCatalogFamiliesUseCase(catalogAdapters);
  const getCatalogFamilyVariants = new GetCatalogFamilyVariantsUseCase(catalogAdapters);
  const getCatalogFamilyPrintZones = new GetCatalogFamilyPrintZonesUseCase(catalogAdapters);
  const resolveProviderProduct = new ResolveProviderProductUseCase(catalogAdapters);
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
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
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
      const result = await getProviderCatalog.execute(provider, request.params.catalogUid);
      if (!result.ok) {
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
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
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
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
          message: 'Request body failed HydrateCatalogFamiliesRequest schema validation.',
        });
      }

      const result = await hydrateCatalogFamilies.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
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
          message: 'Request body failed CatalogFamilyVariantsRequest schema validation.',
        });
      }

      const result = await getCatalogFamilyVariants.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string; catalogUid: string } }>(
    '/v1/providers/:provider/catalogs/:catalogUid/print-zones',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateCatalogFamilyPrintZonesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CatalogFamilyPrintZonesRequest schema validation.',
        });
      }

      const result = await getCatalogFamilyPrintZones.execute(
        provider,
        request.params.catalogUid,
        validation.data,
      );
      if (!result.ok) {
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { provider: string } }>(
    '/v1/providers/:provider/products/resolve',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const provider = request.params.provider.trim().toLowerCase() as ProviderId;
      if (!VALID_PROVIDERS.has(provider)) {
        return reply.status(400).send({
          code: 'UNSUPPORTED_PROVIDER',
          message: `Unsupported POD provider: ${request.params.provider}`,
        });
      }
      const validation = validateResolveSupplierProductRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed ResolveSupplierProductRequest schema validation.',
        });
      }

      const result = await resolveProviderProduct.execute(provider, validation.data);
      if (!result.ok) {
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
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
        return reply.status(resolveCatalogErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  return app;
}
