import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateAddBundleItemRequest,
  validateCreateProductBundleRequest,
  validateCreateProductOfferRequest,
  validateRefreshBundlePricesRequest,
  validateRefreshOfferPricesRequest,
  validateUpdateBundleItemRequest,
  validateUpdateProductBundleRequest,
  validateUpdateProductOfferRequest,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import {
  AddBundleItemUseCase,
  CreateProductBundleUseCase,
  DeleteProductBundleUseCase,
  GetProductBundleUseCase,
  ListProductBundlesUseCase,
  RefreshProductBundlePricesUseCase,
  RemoveBundleItemUseCase,
  UpdateBundleItemUseCase,
  UpdateProductBundleUseCase,
} from '../../application/use-cases/product-bundles.use-cases.js';
import {
  CreateProductOfferUseCase,
  DeleteProductOfferUseCase,
  GetProductOfferUseCase,
  ListProductOffersUseCase,
  RefreshProductOfferPricesUseCase,
  UpdateProductOfferUseCase,
} from '../../application/use-cases/product-offers.use-cases.js';
import type { ProductBundleRepository } from '../../domain/ports/product-bundle.repository.js';
import type { ProductOfferRepository } from '../../domain/ports/product-offer.repository.js';

export interface MerchandisingAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildMerchandisingServerDeps {
  readonly offerRepository: ProductOfferRepository;
  readonly bundleRepository: ProductBundleRepository;
  readonly auth?: MerchandisingAuthConfig;
}

function parsePaginationQuery(query: { limit?: string; offset?: string }):
  | { ok: true; limit: number; offset: number }
  | { ok: false; message: string } {
  let limit = 24;
  if (query.limit !== undefined && query.limit.trim() !== '') {
    limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return { ok: false, message: 'limit must be an integer between 1 and 100.' };
    }
  }
  let offset = 0;
  if (query.offset !== undefined && query.offset.trim() !== '') {
    offset = Number(query.offset);
    if (!Number.isInteger(offset) || offset < 0) {
      return { ok: false, message: 'offset must be a non-negative integer.' };
    }
  }
  return { ok: true, limit, offset };
}

function mapDomainErrorStatus(code: string): number {
  if (
    code === 'OFFER_NOT_FOUND' ||
    code === 'BUNDLE_NOT_FOUND' ||
    code === 'BUNDLE_ITEM_NOT_FOUND'
  ) {
    return 404;
  }
  return 400;
}

export function buildServer(deps: BuildMerchandisingServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();

  const listOffers = new ListProductOffersUseCase(deps.offerRepository);
  const getOffer = new GetProductOfferUseCase(deps.offerRepository);
  const createOffer = new CreateProductOfferUseCase(deps.offerRepository);
  const updateOffer = new UpdateProductOfferUseCase(deps.offerRepository);
  const deleteOffer = new DeleteProductOfferUseCase(deps.offerRepository);
  const refreshOfferPrices = new RefreshProductOfferPricesUseCase(deps.offerRepository);

  const listBundles = new ListProductBundlesUseCase(deps.bundleRepository);
  const getBundle = new GetProductBundleUseCase(deps.bundleRepository);
  const createBundle = new CreateProductBundleUseCase(deps.bundleRepository);
  const updateBundle = new UpdateProductBundleUseCase(deps.bundleRepository);
  const deleteBundle = new DeleteProductBundleUseCase(deps.bundleRepository);
  const addBundleItem = new AddBundleItemUseCase(deps.bundleRepository);
  const updateBundleItem = new UpdateBundleItemUseCase(deps.bundleRepository);
  const removeBundleItem = new RemoveBundleItemUseCase(deps.bundleRepository);
  const refreshBundlePrices = new RefreshProductBundlePricesUseCase(deps.bundleRepository);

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
    service: 'merchandising',
  }));

  app.get<{
    Querystring: {
      search?: string;
      country?: string;
      currency?: string;
      limit?: string;
      offset?: string;
    };
  }>('/v1/offers', { preHandler: viewerOrAboveGuard }, async (request, reply) => {
    const paging = parsePaginationQuery(request.query);
    if (!paging.ok) {
      return reply.status(400).send({ code: 'INVALID_FILTER', message: paging.message });
    }
    const page = await listOffers.execute({
      ...(request.query.search?.trim() ? { search: request.query.search.trim() } : {}),
      ...(request.query.country?.trim()
        ? { country: request.query.country.trim().toUpperCase() }
        : {}),
      ...(request.query.currency?.trim()
        ? { currency: request.query.currency.trim().toUpperCase() }
        : {}),
      limit: paging.limit,
      offset: paging.offset,
    });
    return reply.status(200).send(page);
  });

  app.post('/v1/offers', { preHandler: operatorOrAdminGuard }, async (request, reply) => {
    const validation = validateCreateProductOfferRequest(request.body ?? {});
    if (!validation.ok || !validation.data) {
      return reply.status(400).send({
        code: 'CONTRACT_VALIDATION_ERROR',
        message: 'Request body failed CreateProductOfferRequest schema validation.',
      });
    }
    const result = await createOffer.execute(
      validation.data,
      request.actor?.sub ?? 'unknown',
    );
    if (!result.ok) {
      return reply.status(mapDomainErrorStatus(result.error.code)).send({
        code: result.error.code,
        message: result.error.message,
      });
    }
    return reply.status(201).send(result.value);
  });

  app.get<{ Params: { id: string } }>(
    '/v1/offers/:id',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getOffer.execute(request.params.id);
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
    '/v1/offers/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateProductOfferRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateProductOfferRequest schema validation.',
        });
      }
      const result = await updateOffer.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/offers/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const result = await deleteOffer.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/offers/:id/refresh-prices',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateRefreshOfferPricesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed RefreshOfferPricesRequest schema validation.',
        });
      }
      const result = await refreshOfferPrices.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{
    Querystring: {
      search?: string;
      country?: string;
      currency?: string;
      limit?: string;
      offset?: string;
    };
  }>('/v1/bundles', { preHandler: viewerOrAboveGuard }, async (request, reply) => {
    const paging = parsePaginationQuery(request.query);
    if (!paging.ok) {
      return reply.status(400).send({ code: 'INVALID_FILTER', message: paging.message });
    }
    const page = await listBundles.execute({
      ...(request.query.search?.trim() ? { search: request.query.search.trim() } : {}),
      ...(request.query.country?.trim()
        ? { country: request.query.country.trim().toUpperCase() }
        : {}),
      ...(request.query.currency?.trim()
        ? { currency: request.query.currency.trim().toUpperCase() }
        : {}),
      limit: paging.limit,
      offset: paging.offset,
    });
    return reply.status(200).send(page);
  });

  app.post('/v1/bundles', { preHandler: operatorOrAdminGuard }, async (request, reply) => {
    const validation = validateCreateProductBundleRequest(request.body ?? {});
    if (!validation.ok || !validation.data) {
      return reply.status(400).send({
        code: 'CONTRACT_VALIDATION_ERROR',
        message: 'Request body failed CreateProductBundleRequest schema validation.',
      });
    }
    const result = await createBundle.execute(
      validation.data,
      request.actor?.sub ?? 'unknown',
    );
    if (!result.ok) {
      return reply.status(mapDomainErrorStatus(result.error.code)).send({
        code: result.error.code,
        message: result.error.message,
      });
    }
    return reply.status(201).send(result.value);
  });

  app.get<{ Params: { id: string } }>(
    '/v1/bundles/:id',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getBundle.execute(request.params.id);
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
    '/v1/bundles/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateProductBundleRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateProductBundleRequest schema validation.',
        });
      }
      const result = await updateBundle.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/bundles/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const result = await deleteBundle.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/bundles/:id/items',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateAddBundleItemRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed AddBundleItemRequest schema validation.',
        });
      }
      const result = await addBundleItem.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(201).send(result.value);
    },
  );

  app.patch<{ Params: { id: string; itemId: string } }>(
    '/v1/bundles/:id/items/:itemId',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateBundleItemRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateBundleItemRequest schema validation.',
        });
      }
      const result = await updateBundleItem.execute(
        request.params.id,
        request.params.itemId,
        validation.data,
      );
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.delete<{ Params: { id: string; itemId: string } }>(
    '/v1/bundles/:id/items/:itemId',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const result = await removeBundleItem.execute(
        request.params.id,
        request.params.itemId,
      );
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/bundles/:id/refresh-prices',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateRefreshBundlePricesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed RefreshBundlePricesRequest schema validation.',
        });
      }
      const result = await refreshBundlePrices.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  return app;
}
