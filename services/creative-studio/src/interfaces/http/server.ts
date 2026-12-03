import Fastify, { type FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateCreateMockupRenderJobRequest,
  validateResolvePrintProfilesRequest,
  type BlankCategory,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { DeleteArtworkPackageUseCase } from '../../application/use-cases/delete-artwork-package.use-case.js';
import { DeleteMockupUseCase } from '../../application/use-cases/delete-mockup.use-case.js';
import { GetArtworkPackageUseCase } from '../../application/use-cases/get-artwork-package.use-case.js';
import { GetMockupImageUseCase } from '../../application/use-cases/get-mockup-image.use-case.js';
import { GetMockupJobUseCase } from '../../application/use-cases/get-mockup-job.use-case.js';
import { ListArtworkPackagesUseCase } from '../../application/use-cases/list-artwork-packages.use-case.js';
import { ListPrintProfilesUseCase } from '../../application/use-cases/list-print-profiles.use-case.js';
import { ListStudioBasesUseCase } from '../../application/use-cases/list-studio-bases.use-case.js';
import { ListMockupsUseCase } from '../../application/use-cases/list-mockups.use-case.js';
import { ResolvePrintProfilesUseCase } from '../../application/use-cases/resolve-print-profiles.use-case.js';
import { StartMockupRenderJobUseCase } from '../../application/use-cases/start-mockup-render-job.use-case.js';
import { UploadArtworkPackageUseCase } from '../../application/use-cases/upload-artwork-package.use-case.js';
import { MAX_ARTWORK_BYTES } from '../../domain/entities/artwork-package.js';
import type { AiMockupGeneratorPort } from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { ImageProcessorPort } from '../../domain/ports/image-processor.port.js';
import type { MockupCompositorPort } from '../../domain/ports/mockup-compositor.port.js';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import { GeminiMockupAdapter } from '../../infrastructure/adapters/gemini/gemini-mockup.adapter.js';
import { SharpImageProcessorAdapter } from '../../infrastructure/adapters/imaging/sharp-image-processor.adapter.js';
import { SharpMockupCompositorAdapter } from '../../infrastructure/adapters/imaging/sharp-mockup-compositor.adapter.js';
import { InMemoryObjectStorageAdapter } from '../../infrastructure/adapters/storage/in-memory-object-storage.adapter.js';
import {
  InMemoryArtworkPackageRepository,
  InMemoryMockupRepository,
} from '../../infrastructure/persistence/in-memory-creative.repositories.js';
import { createCreativeStudioActivities } from '../temporal/creative-render.activities.js';
import { InProcessMockupDispatcher } from '../temporal/in-process-mockup.dispatcher.js';

export interface CreativeAuthConfig {
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
}

export interface BuildCreativeServerDeps {
  readonly artworkRepository?: ArtworkPackageRepository;
  readonly mockupRepository?: MockupRepository;
  readonly objectStorage?: ObjectStoragePort;
  readonly imageProcessor?: ImageProcessorPort;
  readonly compositor?: MockupCompositorPort;
  readonly aiGenerator?: AiMockupGeneratorPort;
  readonly dispatcher?: MockupJobDispatcherPort;
  readonly auth?: CreativeAuthConfig;
}

const VALID_CATEGORIES = new Set<BlankCategory>([
  'mug',
  't-shirt',
  'hoodie',
  'poster',
  'tote',
  'phone-case',
  'pillow',
  'uncategorized',
]);

export function buildServer(deps: BuildCreativeServerDeps = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();

  const artworkRepository =
    deps.artworkRepository ?? new InMemoryArtworkPackageRepository();
  const mockupRepository = deps.mockupRepository ?? new InMemoryMockupRepository();
  const objectStorage = deps.objectStorage ?? new InMemoryObjectStorageAdapter();
  const imageProcessor = deps.imageProcessor ?? new SharpImageProcessorAdapter();
  const compositor = deps.compositor ?? new SharpMockupCompositorAdapter();
  const aiGenerator =
    deps.aiGenerator ?? new GeminiMockupAdapter({ mode: providerConfig.mode });

  const dispatcher =
    deps.dispatcher ??
    new InProcessMockupDispatcher(
      createCreativeStudioActivities({
        artworkRepository,
        mockupRepository,
        objectStorage,
        compositor,
        aiGenerator,
      }),
    );

  void app.register(multipart, {
    limits: {
      fileSize: MAX_ARTWORK_BYTES + 1024,
      files: 1,
    },
  });

  const listProfiles = new ListPrintProfilesUseCase();
  const resolveProfiles = new ResolvePrintProfilesUseCase();
  const listStudioBases = new ListStudioBasesUseCase();
  const uploadArtwork = new UploadArtworkPackageUseCase(
    artworkRepository,
    imageProcessor,
    objectStorage,
  );
  const listArtwork = new ListArtworkPackagesUseCase(artworkRepository);
  const getArtwork = new GetArtworkPackageUseCase(artworkRepository, objectStorage);
  const deleteArtwork = new DeleteArtworkPackageUseCase(artworkRepository);
  const startMockupJob = new StartMockupRenderJobUseCase(
    artworkRepository,
    mockupRepository,
    dispatcher,
  );
  const getMockupJob = new GetMockupJobUseCase(mockupRepository);
  const listMockups = new ListMockupsUseCase(mockupRepository);
  const getMockupImage = new GetMockupImageUseCase(mockupRepository, objectStorage);
  const deleteMockup = new DeleteMockupUseCase(mockupRepository);

  const publicKeyPem = deps.auth?.publicKeyPem ?? process.env.INTERNAL_JWT_PUBLIC_KEY;
  const jwksUrl = deps.auth?.jwksUrl ?? process.env.INTERNAL_JWT_JWKS_URL;
  const allowMockKey = deps.auth?.allowMockKey ?? providerConfig.mode === 'mock';

  const baseAuthConfig = {
    issuer: DEFAULT_JWT_AUDIENCE ? DEFAULT_JWT_ISSUER : DEFAULT_JWT_ISSUER,
    audience: DEFAULT_JWT_AUDIENCE,
    allowMockKey,
    ...(publicKeyPem !== undefined ? { publicKeyPem } : {}),
    ...(jwksUrl !== undefined ? { jwksUrl } : {}),
  };

  const viewerOrAbove = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['viewer', 'operator', 'admin'],
  });
  const operatorOrAbove = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['operator', 'admin'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'creative-studio',
  }));

  app.get<{ Querystring: { category?: string } }>(
    '/v1/print-profiles',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const rawCat = request.query.category?.trim();
      if (rawCat && !VALID_CATEGORIES.has(rawCat as BlankCategory)) {
        return reply.status(400).send({
          code: 'INVALID_CATEGORY',
          message: `Unsupported category: ${rawCat}`,
        });
      }
      return reply
        .status(200)
        .send({ items: listProfiles.execute(rawCat as BlankCategory | undefined) });
    },
  );

  app.post(
    '/v1/print-profiles/resolve',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const validation = validateResolvePrintProfilesRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed ResolvePrintProfilesRequest schema validation.',
        });
      }
      return reply.status(200).send({
        items: resolveProfiles.execute(validation.data),
      });
    },
  );

  app.get<{ Querystring: { category?: string } }>(
    '/v1/studio-bases',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const rawCat = request.query.category?.trim();
      if (rawCat && !VALID_CATEGORIES.has(rawCat as BlankCategory)) {
        return reply.status(400).send({
          code: 'INVALID_CATEGORY',
          message: `Unsupported category: ${rawCat}`,
        });
      }
      return reply
        .status(200)
        .send({ items: listStudioBases.execute(rawCat as BlankCategory | undefined) });
    },
  );

  app.get<{
    Querystring: { search?: string; profileId?: string; limit?: string; offset?: string };
  }>('/v1/artwork-packages', { preHandler: viewerOrAbove }, async (request) => {
    const limit = Math.min(100, Math.max(1, Number(request.query.limit ?? 24) || 24));
    const offset = Math.max(0, Number(request.query.offset ?? 0) || 0);
    return listArtwork.execute({
      ...(request.query.search ? { search: request.query.search } : {}),
      ...(request.query.profileId ? { profileId: request.query.profileId } : {}),
      limit,
      offset,
    });
  });

  app.post(
    '/v1/artwork-packages',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      if (!request.isMultipart()) {
        return reply.status(400).send({
          code: 'INVALID_MULTIPART',
          message: 'Expected multipart/form-data upload.',
        });
      }

      let fileBytes: Buffer | null = null;
      let declaredMimeType: string | undefined;
      let filename = 'artwork';
      let title: string | undefined;
      let targetProfileId: string | undefined;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileBytes = await part.toBuffer();
          declaredMimeType = part.mimetype;
          filename = part.filename || 'artwork';
        } else if (part.fieldname === 'title' && typeof part.value === 'string') {
          title = part.value;
        } else if (part.fieldname === 'targetProfileId' && typeof part.value === 'string') {
          const trimmed = part.value.trim();
          if (trimmed.length > 0) targetProfileId = trimmed;
        }
      }

      if (!fileBytes) {
        return reply.status(400).send({
          code: 'MISSING_FILE',
          message: 'Multipart form must include a file field.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await uploadArtwork.execute({
        title: title?.trim() || filename.replace(/\.[^.]+$/, '') || 'Untitled Artwork',
        fileBytes,
        ...(declaredMimeType !== undefined ? { declaredMimeType } : {}),
        ...(targetProfileId !== undefined ? { targetProfileId } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        uploadedBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'ARTWORK_PREFLIGHT_FAILED'
              ? 422
              : result.error.code === 'ARTWORK_TOO_LARGE'
                ? 413
                : result.error.code === 'UNSUPPORTED_ARTWORK_MIME'
                  ? 415
                  : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
          ...(result.error.details !== undefined ? { details: result.error.details } : {}),
        });
      }

      return reply.status(result.value.replayed ? 200 : 201).send(result.value.artwork);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/artwork-packages/:id',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getArtwork.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/artwork-packages/:id/file',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getArtwork.getBinary(request.params.id, 'file');
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.object.contentType)
        .header('etag', `"${result.value.artwork.contentHash}"`)
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.object.body));
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/artwork-packages/:id/thumbnail',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getArtwork.getBinary(request.params.id, 'thumbnail');
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.object.contentType)
        .header('etag', `"${result.value.artwork.contentHash}-thumb"`)
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.object.body));
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/artwork-packages/:id',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const result = await deleteArtwork.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
    },
  );

  app.post(
    '/v1/mockup-jobs',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validateCreateMockupRenderJobRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CreateMockupRenderJobRequest schema validation.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await startMockupJob.execute({
        request: validation.data,
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        requestedBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'ARTWORK_PACKAGE_NOT_FOUND' ||
                result.error.code === 'PRINT_PROFILE_NOT_FOUND'
              ? 404
              : result.error.code === 'ARTWORK_INCOMPATIBLE_WITH_PROFILE'
                ? 422
                : result.error.code === 'PRINT_PROFILE_MISMATCH'
                  ? 400
                  : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
          ...(result.error.details !== undefined ? { details: result.error.details } : {}),
        });
      }

      return reply.status(202).send(result.value);
    },
  );

  app.get<{ Params: { jobId: string } }>(
    '/v1/mockup-jobs/:jobId',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getMockupJob.execute(request.params.jobId);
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
    Querystring: { offerId?: string; bundleItemId?: string; artworkPackageId?: string };
  }>('/v1/mockups', { preHandler: viewerOrAbove }, async (request) => {
    const items = await listMockups.execute({
      ...(request.query.offerId ? { offerId: request.query.offerId } : {}),
      ...(request.query.bundleItemId ? { bundleItemId: request.query.bundleItemId } : {}),
      ...(request.query.artworkPackageId
        ? { artworkPackageId: request.query.artworkPackageId }
        : {}),
    });
    return { items };
  });

  app.get<{ Params: { id: string } }>(
    '/v1/mockups/:id/image',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getMockupImage.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.object.contentType)
        .header('etag', `"${result.value.mockup.contentHash}"`)
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.object.body));
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/mockups/:id',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const result = await deleteMockup.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
    },
  );

  return app;
}
