import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateAddBundleItemRequest,
  validateAddTemplateToBundleRequest,
  validateAdminSpecOverrideRequest,
  validateCreateOfferFromTemplateRequest,
  validateCreateProductBundleRequest,
  validateCreateProductOfferRequest,
  validateCreateProductTemplateRequest,
  validateRefreshBundlePricesRequest,
  validateRefreshOfferPricesRequest,
  validateTransitionOfferStatusRequest,
  validateUpdateBundleItemCreativeRequest,
  validateUpdateBundleItemRequest,
  validateUpdateBundlePricingRequest,
  validateUpdateOfferCreativeRequest,
  validateUpdateOfferPricingRequest,
  validateUpdateProductBundleRequest,
  validateUpdateProductOfferRequest,
  validateUpdateProductTemplateRequest,
  validateVerifyPrintZoneSampleRequest,
  type CilqeProductTemplateStatus,
  type PrintPlacement,
  type ProductTemplateSampleVerified,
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
  TransitionProductBundleStatusUseCase,
  UpdateBundleItemCreativeUseCase,
  UpdateBundleItemUseCase,
  UpdateProductBundlePricingUseCase,
  UpdateProductBundleUseCase,
} from '../../application/use-cases/product-bundles.use-cases.js';
import {
  CreateProductOfferUseCase,
  DeleteProductOfferUseCase,
  GetProductOfferUseCase,
  ListProductOffersUseCase,
  RefreshProductOfferPricesUseCase,
  TransitionProductOfferStatusUseCase,
  UpdateProductOfferCreativeUseCase,
  UpdateProductOfferPricingUseCase,
  UpdateProductOfferUseCase,
} from '../../application/use-cases/product-offers.use-cases.js';
import {
  AddTemplateToBundleUseCase,
  CreateOfferFromTemplateUseCase,
  CreateProductTemplateUseCase,
  DeleteProductTemplateUseCase,
  GetProductTemplateUseCase,
  ListProductTemplatesUseCase,
  ListSampleVerificationsUseCase,
  RecordAdminSpecOverrideUseCase,
  UpdateProductTemplateUseCase,
  VerifyPrintZoneSampleUseCase,
} from '../../application/use-cases/product-templates.use-cases.js';
import type { ProductBundleRepository } from '../../domain/ports/product-bundle.repository.js';
import type { ProductOfferRepository } from '../../domain/ports/product-offer.repository.js';
import type { ProductTemplateRepository } from '../../domain/ports/product-template.repository.js';
import type { SampleVerificationRepository } from '../../domain/ports/sample-verification.repository.js';
import {
  InMemoryProductTemplateRepository,
  InMemorySampleVerificationRepository,
} from '../../infrastructure/persistence/in-memory-merchandising.repositories.js';

export interface MerchandisingAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildMerchandisingServerDeps {
  readonly offerRepository: ProductOfferRepository;
  readonly bundleRepository: ProductBundleRepository;
  readonly templateRepository?: ProductTemplateRepository;
  readonly sampleVerificationRepository?: SampleVerificationRepository;
  readonly onSampleVerified?: (event: ProductTemplateSampleVerified) => void | Promise<void>;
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
    code === 'BUNDLE_ITEM_NOT_FOUND' ||
    code === 'TEMPLATE_NOT_FOUND' ||
    code === 'PRINT_ZONE_NOT_FOUND'
  ) {
    return 404;
  }
  if (
    code === 'TEMPLATE_NOT_ACTIVE' ||
    code === 'IDEMPOTENCY_KEY_CONFLICT' ||
    code === 'BUNDLE_MARKET_MISMATCH'
  ) {
    return 409;
  }
  if (
    code === 'MARGIN_BELOW_FLOOR' ||
    code === 'CREATIVE_BINDING_INCOMPLETE' ||
    code === 'BUNDLE_EMPTY' ||
    code === 'TEMPLATE_INCOMPLETE' ||
    code === 'INVALID_SAMPLE_VERIFICATION' ||
    code === 'UNVERIFIED_STRUCTURAL_PRINT_SPEC' ||
    code === 'STRUCTURAL_OVERRIDE_FORBIDDEN' ||
    code === 'OVERRIDE_NOT_APPLICABLE' ||
    code === 'INVALID_OVERRIDE_REASON'
  ) {
    return 422;
  }
  return 400;
}

const VALID_TEMPLATE_STATUSES = new Set<CilqeProductTemplateStatus>([
  'DRAFT',
  'ACTIVE',
  'ARCHIVED',
]);

const VALID_PRINT_PLACEMENTS = new Set<PrintPlacement>([
  'default',
  'back',
  'sleeve_left',
  'sleeve_right',
  'neck_outer',
  'neck_inner',
]);

export function buildServer(deps: BuildMerchandisingServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();

  const listOffers = new ListProductOffersUseCase(deps.offerRepository);
  const getOffer = new GetProductOfferUseCase(deps.offerRepository);
  const createOffer = new CreateProductOfferUseCase(deps.offerRepository);
  const updateOffer = new UpdateProductOfferUseCase(deps.offerRepository);
  const deleteOffer = new DeleteProductOfferUseCase(deps.offerRepository);
  const refreshOfferPrices = new RefreshProductOfferPricesUseCase(deps.offerRepository);
  const updateOfferPricing = new UpdateProductOfferPricingUseCase(deps.offerRepository);
  const updateOfferCreative = new UpdateProductOfferCreativeUseCase(deps.offerRepository);
  const transitionOfferStatus = new TransitionProductOfferStatusUseCase(deps.offerRepository);

  const listBundles = new ListProductBundlesUseCase(deps.bundleRepository);
  const getBundle = new GetProductBundleUseCase(deps.bundleRepository);
  const createBundle = new CreateProductBundleUseCase(deps.bundleRepository);
  const updateBundle = new UpdateProductBundleUseCase(deps.bundleRepository);
  const deleteBundle = new DeleteProductBundleUseCase(deps.bundleRepository);
  const addBundleItem = new AddBundleItemUseCase(deps.bundleRepository);
  const updateBundleItem = new UpdateBundleItemUseCase(deps.bundleRepository);
  const removeBundleItem = new RemoveBundleItemUseCase(deps.bundleRepository);
  const refreshBundlePrices = new RefreshProductBundlePricesUseCase(deps.bundleRepository);
  const updateBundlePricing = new UpdateProductBundlePricingUseCase(deps.bundleRepository);
  const updateBundleItemCreative = new UpdateBundleItemCreativeUseCase(deps.bundleRepository);
  const transitionBundleStatus = new TransitionProductBundleStatusUseCase(
    deps.bundleRepository,
  );

  const templateRepository =
    deps.templateRepository ?? new InMemoryProductTemplateRepository();
  const sampleVerificationRepository =
    deps.sampleVerificationRepository ?? new InMemorySampleVerificationRepository();
  const listTemplates = new ListProductTemplatesUseCase(templateRepository);
  const getTemplate = new GetProductTemplateUseCase(templateRepository);
  const createTemplate = new CreateProductTemplateUseCase(templateRepository);
  const updateTemplate = new UpdateProductTemplateUseCase(templateRepository);
  const deleteTemplate = new DeleteProductTemplateUseCase(templateRepository);
  const createOfferFromTemplate = new CreateOfferFromTemplateUseCase(
    templateRepository,
    deps.offerRepository,
  );
  const addTemplateToBundle = new AddTemplateToBundleUseCase(
    templateRepository,
    deps.bundleRepository,
  );
  const verifyZoneSample = new VerifyPrintZoneSampleUseCase(
    templateRepository,
    sampleVerificationRepository,
  );
  const listSampleVerifications = new ListSampleVerificationsUseCase(
    templateRepository,
    sampleVerificationRepository,
  );
  const recordSpecOverride = new RecordAdminSpecOverrideUseCase(templateRepository);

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

  app.put<{ Params: { id: string } }>(
    '/v1/offers/:id/pricing',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateOfferPricingRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateOfferPricingRequest schema validation.',
        });
      }
      const result = await updateOfferPricing.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.put<{ Params: { id: string } }>(
    '/v1/offers/:id/creative',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateOfferCreativeRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateOfferCreativeRequest schema validation.',
        });
      }
      const result = await updateOfferCreative.execute(request.params.id, validation.data);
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
    '/v1/offers/:id/status',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateTransitionOfferStatusRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed TransitionOfferStatusRequest schema validation.',
        });
      }
      const result = await transitionOfferStatus.execute(
        request.params.id,
        validation.data.status,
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

  app.put<{ Params: { id: string } }>(
    '/v1/bundles/:id/pricing',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateBundlePricingRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateBundlePricingRequest schema validation.',
        });
      }
      const result = await updateBundlePricing.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.put<{ Params: { id: string; itemId: string } }>(
    '/v1/bundles/:id/items/:itemId/creative',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateBundleItemCreativeRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateBundleItemCreativeRequest schema validation.',
        });
      }
      const result = await updateBundleItemCreative.execute(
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

  app.post<{ Params: { id: string } }>(
    '/v1/bundles/:id/status',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateTransitionOfferStatusRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed TransitionOfferStatusRequest schema validation.',
        });
      }
      const result = await transitionBundleStatus.execute(
        request.params.id,
        validation.data.status,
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

  const adminOnlyGuard = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['admin'],
  });

  app.get<{
    Querystring: { status?: string; q?: string; limit?: string; offset?: string };
  }>('/v1/product-templates', { preHandler: viewerOrAboveGuard }, async (request, reply) => {
    const pag = parsePaginationQuery(request.query);
    if (!pag.ok) {
      return reply.status(400).send({
        code: 'INVALID_PAGINATION',
        message: pag.message,
      });
    }
    const rawStatus = request.query.status?.trim();
    if (rawStatus && !VALID_TEMPLATE_STATUSES.has(rawStatus as CilqeProductTemplateStatus)) {
      return reply.status(400).send({
        code: 'INVALID_TEMPLATE_STATUS',
        message: `Unsupported status filter: ${rawStatus}`,
      });
    }
    return listTemplates.execute({
      ...(rawStatus ? { status: rawStatus as CilqeProductTemplateStatus } : {}),
      ...(request.query.q ? { q: request.query.q } : {}),
      limit: pag.limit,
      offset: pag.offset,
    });
  });

  app.post('/v1/product-templates', { preHandler: operatorOrAdminGuard }, async (request, reply) => {
    const validation = validateCreateProductTemplateRequest(request.body ?? {});
    if (!validation.ok || !validation.data) {
      return reply.status(400).send({
        code: 'CONTRACT_VALIDATION_ERROR',
        message: 'Request body failed CreateProductTemplateRequest schema validation.',
      });
    }
    const rawIdem = request.headers['idempotency-key'];
    const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;
    const result = await createTemplate.execute(
      validation.data,
      request.actor?.sub ?? 'unknown',
      idempotencyKey,
    );
    if (!result.ok) {
      return reply.status(mapDomainErrorStatus(result.error.code)).send({
        code: result.error.code,
        message: result.error.message,
      });
    }
    return reply.status(result.value.replayed ? 200 : 201).send(result.value.template);
  });

  app.get<{ Params: { id: string } }>(
    '/v1/product-templates/:id',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await getTemplate.execute(request.params.id);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/v1/product-templates/:id',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateUpdateProductTemplateRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateProductTemplateRequest schema validation.',
        });
      }
      const result = await updateTemplate.execute(request.params.id, validation.data);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value.template);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/product-templates/:id',
    { preHandler: adminOnlyGuard },
    async (request, reply) => {
      const result = await deleteTemplate.execute(request.params.id);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/product-templates/:id/create-offer',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateCreateOfferFromTemplateRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CreateOfferFromTemplateRequest schema validation.',
        });
      }
      const result = await createOfferFromTemplate.execute(
        request.params.id,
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
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/product-templates/:id/add-to-bundle',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const validation = validateAddTemplateToBundleRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed AddTemplateToBundleRequest schema validation.',
        });
      }
      const result = await addTemplateToBundle.execute(
        request.params.id,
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
    },
  );

  app.post<{ Params: { id: string; placement: string } }>(
    '/v1/product-templates/:id/zones/:placement/verify-sample',
    { preHandler: operatorOrAdminGuard },
    async (request, reply) => {
      const placementRaw = request.params.placement.trim() as PrintPlacement;
      if (!VALID_PRINT_PLACEMENTS.has(placementRaw)) {
        return reply.status(400).send({
          code: 'INVALID_PLACEMENT',
          message: `Unsupported print placement: ${request.params.placement}`,
        });
      }
      const validation = validateVerifyPrintZoneSampleRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed VerifyPrintZoneSampleRequest schema validation.',
        });
      }
      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;
      const result = await verifyZoneSample.execute(
        request.params.id,
        placementRaw,
        validation.data,
        request.actor?.sub ?? 'unknown',
        idempotencyKey,
      );
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error.code)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      if (!result.value.replayed && result.value.sampleVerifiedEvent) {
        await deps.onSampleVerified?.(result.value.sampleVerifiedEvent);
      }
      return reply.status(result.value.replayed ? 200 : 201).send(result.value.response);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/product-templates/:id/sample-verifications',
    { preHandler: viewerOrAboveGuard },
    async (request, reply) => {
      const result = await listSampleVerifications.execute(request.params.id);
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
    '/v1/product-templates/:id/spec-override',
    { preHandler: adminOnlyGuard },
    async (request, reply) => {
      const validation = validateAdminSpecOverrideRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed AdminSpecOverrideRequest schema validation.',
        });
      }
      const result = await recordSpecOverride.execute(
        request.params.id,
        validation.data.reason,
        request.actor?.sub ?? 'unknown',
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

  return app;
}
