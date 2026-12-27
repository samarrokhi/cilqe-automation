import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateCreateProductDraftRequest,
  validateEditAndApproveReviewRequest,
  validateSubmitReviewDecisionRequest,
  validateUpdateProductDraftRequest,
  type PublishingEligibility,
  type ReviewStatus,
} from '@cilqe/generated-types';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  CreateProductDraftUseCase,
  EditAndApproveReviewUseCase,
  GetProductDraftUseCase,
  GetReviewDetailUseCase,
  GetReviewMetricsUseCase,
  ListProductDraftsUseCase,
  ListReviewsUseCase,
  SubmitReviewDecisionUseCase,
  UpdateProductDraftUseCase,
} from '../../application/use-cases/staging-hitl.use-cases.js';
import type {
  ClockPort,
  HasherPort,
  IdGeneratorPort,
  StagingHitlRepository,
} from '../../domain/ports/staging-hitl.repository.js';
import {
  NodeSha256Hasher,
  RandomIdGenerator,
  SystemClock,
} from '../../infrastructure/crypto/node-runtime.js';

export interface StagingHitlAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildStagingHitlServerDeps {
  readonly repository: StagingHitlRepository;
  readonly hasher?: HasherPort;
  readonly idGen?: IdGeneratorPort;
  readonly clock?: ClockPort;
  readonly auth?: StagingHitlAuthConfig;
}

function parsePaginationQuery(query: { limit?: string; offset?: string }, defaultLimit = 24):
  | { ok: true; limit: number; offset: number }
  | { ok: false; message: string } {
  let limit = defaultLimit;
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
  if (code === 'DRAFT_NOT_FOUND' || code === 'REVIEW_NOT_FOUND') return 404;
  if (code === 'STALE_REVIEW_VERSION' || code === 'IDEMPOTENCY_KEY_CONFLICT') return 409;
  if (code === 'REASON_CODE_REQUIRED') return 422;
  return 400;
}

export function buildServer(deps: BuildStagingHitlServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const useCaseDeps = {
    repository: deps.repository,
    hasher: deps.hasher ?? new NodeSha256Hasher(),
    idGen: deps.idGen ?? new RandomIdGenerator(),
    clock: deps.clock ?? new SystemClock(),
  };

  const createDraft = new CreateProductDraftUseCase(useCaseDeps);
  const listDrafts = new ListProductDraftsUseCase(deps.repository);
  const getDraft = new GetProductDraftUseCase(deps.repository);
  const updateDraft = new UpdateProductDraftUseCase(useCaseDeps);
  const listReviews = new ListReviewsUseCase(deps.repository);
  const getReviewDetail = new GetReviewDetailUseCase(deps.repository);
  const getMetrics = new GetReviewMetricsUseCase(deps.repository);
  const submitDecision = new SubmitReviewDecisionUseCase(useCaseDeps);
  const editAndApprove = new EditAndApproveReviewUseCase(useCaseDeps);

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

  app.get('/health', async () => ({ status: 'ok', service: 'staging-hitl' }));

  app.get(
    '/v1/product-drafts',
    { preHandler: requireViewer },
    async (req, reply) => {
      const q = req.query as { offerId?: string; status?: string; limit?: string; offset?: string };
      const pg = parsePaginationQuery(q, 24);
      if (!pg.ok) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: pg.message });
      const result = await listDrafts.execute({
        offerId: q.offerId,
        status: q.status as ReviewStatus | undefined,
        limit: pg.limit,
        offset: pg.offset,
      });
      return reply.code(200).send(result);
    },
  );

  app.post(
    '/v1/product-drafts',
    { preHandler: requireOperator },
    async (req, reply) => {
      const parsed = validateCreateProductDraftRequest(req.body);
      if (!parsed.ok || !parsed.data) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: JSON.stringify(parsed.errors ?? []),
        });
      }
      const actor = req.actor;
      const idempotencyHeader = req.headers['idempotency-key'];
      const idempotencyKey =
        typeof idempotencyHeader === 'string' && idempotencyHeader.trim() !== ''
          ? idempotencyHeader.trim()
          : null;

      const outcome = await createDraft.execute(
        parsed.data,
        { actorId: actor?.sub ?? 'unknown', roles: actor?.roles ?? [] },
        idempotencyKey,
      );
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(outcome.value.replayed ? 200 : 201).send(outcome.value.draft);
    },
  );

  app.get(
    '/v1/product-drafts/:id',
    { preHandler: requireViewer },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const outcome = await getDraft.execute(id);
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  app.patch(
    '/v1/product-drafts/:id',
    { preHandler: requireOperator },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const parsed = validateUpdateProductDraftRequest(req.body);
      if (!parsed.ok || !parsed.data) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: JSON.stringify(parsed.errors ?? []),
        });
      }
      const outcome = await updateDraft.execute(id, parsed.data);
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  app.get(
    '/v1/reviews',
    { preHandler: requireViewer },
    async (req, reply) => {
      const q = req.query as {
        status?: string;
        eligibility?: string;
        limit?: string;
        offset?: string;
      };
      const pg = parsePaginationQuery(q, 50);
      if (!pg.ok) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: pg.message });
      const result = await listReviews.execute({
        status: q.status as ReviewStatus | undefined,
        eligibility: q.eligibility as PublishingEligibility | undefined,
        limit: pg.limit,
        offset: pg.offset,
      });
      return reply.code(200).send(result);
    },
  );

  app.get(
    '/v1/reviews/metrics',
    { preHandler: requireViewer },
    async (_req, reply) => {
      const metrics = await getMetrics.execute();
      return reply.code(200).send(metrics);
    },
  );

  app.get(
    '/v1/reviews/:reviewId',
    { preHandler: requireViewer },
    async (req, reply) => {
      const { reviewId } = req.params as { reviewId: string };
      const outcome = await getReviewDetail.execute(reviewId);
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  app.post(
    '/v1/reviews/:reviewId/decisions',
    { preHandler: requireOperator },
    async (req, reply) => {
      const { reviewId } = req.params as { reviewId: string };
      const parsed = validateSubmitReviewDecisionRequest(req.body);
      if (!parsed.ok || !parsed.data) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: JSON.stringify(parsed.errors ?? []),
        });
      }
      const actor = req.actor;
      const outcome = await submitDecision.execute(reviewId, parsed.data, {
        actorId: actor?.sub ?? 'unknown',
        roles: actor?.roles ?? [],
      });
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(201).send(outcome.value);
    },
  );

  app.post(
    '/v1/reviews/:reviewId/edit-and-approve',
    { preHandler: requireOperator },
    async (req, reply) => {
      const { reviewId } = req.params as { reviewId: string };
      const parsed = validateEditAndApproveReviewRequest(req.body);
      if (!parsed.ok || !parsed.data) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: JSON.stringify(parsed.errors ?? []),
        });
      }
      const actor = req.actor;
      const outcome = await editAndApprove.execute(reviewId, parsed.data, {
        actorId: actor?.sub ?? 'unknown',
        roles: actor?.roles ?? [],
      });
      if (!outcome.ok) {
        return reply
          .code(mapDomainErrorStatus(outcome.error.code))
          .send({ error: outcome.error.code, message: outcome.error.message });
      }
      return reply.code(200).send(outcome.value);
    },
  );

  return app;
}
