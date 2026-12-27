import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import { validatePublishToShopifyRequest, type ProviderMode } from '@cilqe/generated-types';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  GetPublishJobUseCase,
  GetPublishReceiptUseCase,
  ListPublishReceiptsUseCase,
  ListShopifyVariantBindingsUseCase,
  PublishToShopifyUseCase,
  type CommerceRuntimeConfig,
} from '../../application/use-cases/commerce.use-cases.js';
import type {
  ClockPort,
  CommerceRepository,
  HasherPort,
  IdGeneratorPort,
  ShopifyPublisherPort,
} from '../../domain/ports/commerce.ports.js';
import {
  NodeSha256Hasher,
  RandomIdGenerator,
  SystemClock,
} from '../../infrastructure/crypto/node-runtime.js';

export interface CommerceAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildCommerceServerDeps {
  readonly repository: CommerceRepository;
  readonly publisher: ShopifyPublisherPort;
  readonly config?: Partial<CommerceRuntimeConfig>;
  readonly hasher?: HasherPort;
  readonly idGen?: IdGeneratorPort;
  readonly clock?: ClockPort;
  readonly auth?: CommerceAuthConfig;
}

export function resolveCommerceRuntimeConfig(
  overrides: Partial<CommerceRuntimeConfig> = {},
): CommerceRuntimeConfig {
  const rawMode = (
    overrides.providerMode ??
    process.env.COMMERCE_PROVIDER_MODE ??
    process.env.PROVIDER_MODE ??
    'mock'
  ).toLowerCase();
  const providerMode: ProviderMode =
    rawMode === 'live' || rawMode === 'sandbox' ? rawMode : 'mock';
  const dryRunEnv = (process.env.DRY_RUN_PUBLISH ?? 'true').toLowerCase();
  const dryRunPublish = overrides.dryRunPublish ?? dryRunEnv !== 'false';
  return { providerMode, dryRunPublish };
}

function mapDomainErrorStatus(code: string): number {
  if (code === 'PUBLISH_JOB_NOT_FOUND' || code === 'PUBLISH_RECEIPT_NOT_FOUND') return 404;
  if (code === 'ADMIN_ROLE_REQUIRED_FOR_LIVE_ACTIVE') return 403;
  if (code === 'IDEMPOTENCY_KEY_CONFLICT' || code === 'APPROVAL_CONTENT_HASH_MISMATCH') {
    return 409;
  }
  if (
    code === 'HITL_APPROVAL_REQUIRED' ||
    code === 'MARGIN_BELOW_FLOOR' ||
    code === 'UNVERIFIED_STRUCTURAL_PRINT_SPEC' ||
    code === 'DRY_RUN_PUBLISH_ENABLED' ||
    code === 'SAMPLE_ONLY_CANNOT_ACTIVATE' ||
    code === 'SHOPIFY_CONFIG_MISSING' ||
    code === 'SHOPIFY_PRODUCT_SET_ERROR' ||
    code === 'SHOPIFY_STAGED_UPLOAD_ERROR'
  ) {
    return 422;
  }
  return 502;
}

export function buildServer(deps: BuildCommerceServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const config = resolveCommerceRuntimeConfig(deps.config);

  const publishToShopify = new PublishToShopifyUseCase({
    repository: deps.repository,
    publisher: deps.publisher,
    hasher: deps.hasher ?? new NodeSha256Hasher(),
    idGen: deps.idGen ?? new RandomIdGenerator(),
    clock: deps.clock ?? new SystemClock(),
    config,
  });
  const getJob = new GetPublishJobUseCase(deps.repository);
  const listReceipts = new ListPublishReceiptsUseCase(deps.repository);
  const getReceipt = new GetPublishReceiptUseCase(deps.repository);
  const listBindings = new ListShopifyVariantBindingsUseCase(deps.repository);

  const baseAuthOpts = {
    issuer: process.env.INTERNAL_JWT_ISSUER ?? DEFAULT_JWT_ISSUER,
    audience: process.env.INTERNAL_JWT_AUDIENCE ?? DEFAULT_JWT_AUDIENCE,
    allowMockKey:
      deps.auth?.allowMockKey ??
      (process.env.NODE_ENV !== 'production' && (process.env.PROVIDER_MODE ?? 'mock') === 'mock'),
    ...(deps.auth?.publicKeyPem ?? process.env.INTERNAL_JWT_PUBLIC_KEY
      ? { publicKeyPem: (deps.auth?.publicKeyPem ?? process.env.INTERNAL_JWT_PUBLIC_KEY) as string }
      : {}),
    ...(deps.auth?.jwksUrl ?? process.env.IDENTITY_JWKS_URL
      ? { jwksUrl: (deps.auth?.jwksUrl ?? process.env.IDENTITY_JWKS_URL) as string }
      : {}),
  };

  const requireViewer = createFastifyAuthGuard({
    ...baseAuthOpts,
    allowedRoles: ['viewer', 'operator', 'admin'],
  });
  const requireOperator = createFastifyAuthGuard({
    ...baseAuthOpts,
    allowedRoles: ['operator', 'admin'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'commerce',
    providerMode: config.providerMode,
    dryRunPublish: config.dryRunPublish,
  }));

  app.post(
    '/v1/shopify/publish',
    { preHandler: requireOperator },
    async (req, reply) => {
      const parsed = validatePublishToShopifyRequest(req.body);
      if (!parsed.ok || !parsed.data) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: JSON.stringify(parsed.errors ?? []),
        });
      }
      const actor = req.actor;
      const idempotencyHeader = req.headers['idempotency-key'];
      const explicitKey =
        typeof idempotencyHeader === 'string' && idempotencyHeader.trim() !== ''
          ? idempotencyHeader.trim()
          : null;

      const outcome = await publishToShopify.execute(
        parsed.data,
        { actorId: actor?.sub ?? 'unknown', roles: actor?.roles ?? [] },
        explicitKey,
      );
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(outcome.value.replayed ? 200 : 202).send(outcome.value.job);
    },
  );

  app.get(
    '/v1/publish-jobs/:jobId',
    { preHandler: requireViewer },
    async (req, reply) => {
      const { jobId } = req.params as { jobId: string };
      const outcome = await getJob.execute(jobId);
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  app.get(
    '/v1/publish-receipts',
    { preHandler: requireViewer },
    async (req, reply) => {
      const q = req.query as {
        offerId?: string;
        productDraftId?: string;
        limit?: string;
        offset?: string;
      };
      const limit = q.limit ? Number(q.limit) : 24;
      const offset = q.offset ? Number(q.offset) : 0;
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        return reply
          .code(400)
          .send({ error: 'VALIDATION_ERROR', message: 'limit must be 1..100.' });
      }
      if (!Number.isInteger(offset) || offset < 0) {
        return reply
          .code(400)
          .send({ error: 'VALIDATION_ERROR', message: 'offset must be >= 0.' });
      }
      const result = await listReceipts.execute({
        offerId: q.offerId,
        productDraftId: q.productDraftId,
        limit,
        offset,
      });
      return reply.code(200).send(result);
    },
  );

  app.get(
    '/v1/publish-receipts/:id',
    { preHandler: requireViewer },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const outcome = await getReceipt.execute(id);
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  app.get(
    '/v1/shopify/bindings',
    { preHandler: requireViewer },
    async (req, reply) => {
      const q = req.query as { offerId?: string; shopifyProductId?: string };
      const result = await listBindings.execute({
        offerId: q.offerId,
        shopifyProductId: q.shopifyProductId,
      });
      return reply.code(200).send(result);
    },
  );

  return app;
}
