import Fastify, { type FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import {
  validateBlankFamilyReadinessRequest,
  validateCreateMockupRenderJobRequest,
  validateGenerateCalibrationGridRequest,
  validateGenerateGuidedMockupPreviewRequest,
  validatePreviewStudioBlankRequest,
  validateResolvePrintProfilesRequest,
  validateSynthesizePatternedBlankRequest,
  validateUpdateStudioBlankCalibrationRequest,
  type BlankCategory,
  type BlankTintMode,
  type PatternSubtype,
  type PrintPlacement,
  type ReferencePhotoRole,
  type StudioPrintZoneDto,
  type TextilePattern,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { DeleteArtworkPackageUseCase } from '../../application/use-cases/delete-artwork-package.use-case.js';
import { DeleteMockupUseCase } from '../../application/use-cases/delete-mockup.use-case.js';
import { DeleteProductReferencePhotoUseCase } from '../../application/use-cases/delete-product-reference-photo.use-case.js';
import { DeleteStudioBlankBaseUseCase } from '../../application/use-cases/delete-studio-blank-base.use-case.js';
import { GenerateCalibrationGridUseCase } from '../../application/use-cases/generate-calibration-grid.use-case.js';
import { GenerateGuidedMockupPreviewUseCase } from '../../application/use-cases/generate-guided-mockup-preview.use-case.js';
import { GetArtworkPackageUseCase } from '../../application/use-cases/get-artwork-package.use-case.js';
import { GetMockupImageUseCase } from '../../application/use-cases/get-mockup-image.use-case.js';
import { GetMockupJobUseCase } from '../../application/use-cases/get-mockup-job.use-case.js';
import { GetPrintSpecDocumentUseCase } from '../../application/use-cases/get-print-spec-document.use-case.js';
import { GetProductReferencePhotoUseCase } from '../../application/use-cases/get-product-reference-photo.use-case.js';
import {
  GetStudioBlankBaseUseCase,
  type BlankAssetLayer,
} from '../../application/use-cases/get-studio-blank-base.use-case.js';
import { GetStudioBlankReadinessUseCase } from '../../application/use-cases/get-studio-blank-readiness.use-case.js';
import { ListArtworkPackagesUseCase } from '../../application/use-cases/list-artwork-packages.use-case.js';
import { ListPrintProfilesUseCase } from '../../application/use-cases/list-print-profiles.use-case.js';
import { ListPrintSpecsUseCase } from '../../application/use-cases/list-print-specs.use-case.js';
import { ListProductReferencePhotosUseCase } from '../../application/use-cases/list-product-reference-photos.use-case.js';
import { ListStudioBasesUseCase } from '../../application/use-cases/list-studio-bases.use-case.js';
import { ListMockupsUseCase } from '../../application/use-cases/list-mockups.use-case.js';
import { ParsePrintSpecDocumentUseCase } from '../../application/use-cases/parse-print-spec-document.use-case.js';
import { PreviewStudioBlankBaseUseCase } from '../../application/use-cases/preview-studio-blank-base.use-case.js';
import { ResolvePrintProfilesUseCase } from '../../application/use-cases/resolve-print-profiles.use-case.js';
import { StartMockupRenderJobUseCase } from '../../application/use-cases/start-mockup-render-job.use-case.js';
import { SuggestPrintSpecDocumentsUseCase } from '../../application/use-cases/suggest-print-specs.use-case.js';
import { SynthesizePatternedBlankUseCase } from '../../application/use-cases/synthesize-patterned-blank.use-case.js';
import { UpdateStudioBlankCalibrationUseCase } from '../../application/use-cases/update-studio-blank-calibration.use-case.js';
import { UploadArtworkPackageUseCase } from '../../application/use-cases/upload-artwork-package.use-case.js';
import { UploadProductReferencePhotoUseCase } from '../../application/use-cases/upload-product-reference-photo.use-case.js';
import { UploadStudioBlankBaseUseCase } from '../../application/use-cases/upload-studio-blank-base.use-case.js';
import { MAX_ARTWORK_BYTES } from '../../domain/entities/artwork-package.js';
import { MAX_PRINT_SPEC_BYTES } from '../../domain/entities/print-spec-document.js';
import type { AiMockupGeneratorPort } from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { BlankCalibratorPort } from '../../domain/ports/blank-calibrator.port.js';
import type { CalibrationGridRendererPort } from '../../domain/ports/calibration-grid-renderer.port.js';
import type { ImageProcessorPort } from '../../domain/ports/image-processor.port.js';
import type { MockupCompositorPort } from '../../domain/ports/mockup-compositor.port.js';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { PrintSpecExtractorPort } from '../../domain/ports/print-spec-extractor.port.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';
import { createAiMockupGenerator } from '../../infrastructure/adapters/imaging/hybrid-ai-mockup.adapter.js';
import { SharpBlankCalibratorAdapter } from '../../infrastructure/adapters/imaging/sharp-blank-calibrator.adapter.js';
import { SharpCalibrationGridAdapter } from '../../infrastructure/adapters/imaging/sharp-calibration-grid.adapter.js';
import { SharpImageProcessorAdapter } from '../../infrastructure/adapters/imaging/sharp-image-processor.adapter.js';
import { SharpMockupCompositorAdapter } from '../../infrastructure/adapters/imaging/sharp-mockup-compositor.adapter.js';
import { SharpPdfPrintSpecExtractorAdapter } from '../../infrastructure/adapters/imaging/sharp-pdf-print-spec-extractor.adapter.js';
import { SharpSyntheticGuideAdapter } from '../../infrastructure/adapters/imaging/sharp-synthetic-guide.adapter.js';
import { InMemoryObjectStorageAdapter } from '../../infrastructure/adapters/storage/in-memory-object-storage.adapter.js';
import {
  InMemoryArtworkPackageRepository,
  InMemoryMockupRepository,
  InMemoryPrintSpecDocumentRepository,
  InMemoryProductReferencePhotoRepository,
  InMemoryStudioBlankBaseRepository,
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
  readonly studioBlankBaseRepository?: StudioBlankBaseRepository;
  readonly printSpecRepository?: PrintSpecDocumentRepository;
  readonly referencePhotoRepository?: ProductReferencePhotoRepository;
  readonly objectStorage?: ObjectStoragePort;
  readonly imageProcessor?: ImageProcessorPort;
  readonly blankCalibrator?: BlankCalibratorPort;
  readonly printSpecExtractor?: PrintSpecExtractorPort;
  readonly calibrationGridRenderer?: CalibrationGridRendererPort;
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

const VALID_TEXTILE_PATTERNS = new Set<TextilePattern>([
  'SOLID',
  'HEATHER',
  'GARMENT_DYED',
  'PATTERNED',
  'RIGID',
]);

const VALID_TINT_MODES = new Set<BlankTintMode>(['NONE', 'RECOLOR', 'SVG']);
const VALID_PATTERN_SUBTYPES = new Set<PatternSubtype>([
  'CONTRAST_TRIM',
  'ALLOVER_REPEAT',
  'ORGANIC_DYE',
]);
const VALID_REFERENCE_ROLES = new Set<ReferencePhotoRole>([
  'PRODUCT_BASE',
  'COLORWAY_EXACT',
  'PATTERN_SWATCH',
]);
const VALID_BLANK_LAYERS = new Set<BlankAssetLayer>([
  'base',
  'mask',
  'lighting',
  'displacement',
]);

const VALID_PLACEMENTS = new Set<PrintPlacement>([
  'default',
  'back',
  'sleeve_left',
  'sleeve_right',
  'neck_outer',
  'neck_inner',
]);

export function buildServer(deps: BuildCreativeServerDeps = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();
  const creativeProviderConfig = resolveProviderConfig(process.env, 'CREATIVE_PROVIDER_MODE');

  const artworkRepository =
    deps.artworkRepository ?? new InMemoryArtworkPackageRepository();
  const mockupRepository = deps.mockupRepository ?? new InMemoryMockupRepository();
  const studioBlankBaseRepository =
    deps.studioBlankBaseRepository ?? new InMemoryStudioBlankBaseRepository();
  const printSpecRepository =
    deps.printSpecRepository ?? new InMemoryPrintSpecDocumentRepository();
  const referencePhotoRepository =
    deps.referencePhotoRepository ?? new InMemoryProductReferencePhotoRepository();
  const objectStorage = deps.objectStorage ?? new InMemoryObjectStorageAdapter();
  const imageProcessor = deps.imageProcessor ?? new SharpImageProcessorAdapter();
  const blankCalibrator = deps.blankCalibrator ?? new SharpBlankCalibratorAdapter();
  const printSpecExtractor =
    deps.printSpecExtractor ?? new SharpPdfPrintSpecExtractorAdapter();
  const calibrationGridRenderer =
    deps.calibrationGridRenderer ?? new SharpCalibrationGridAdapter();
  const compositor = deps.compositor ?? new SharpMockupCompositorAdapter(objectStorage);
  const aiGenerator =
    deps.aiGenerator ?? createAiMockupGenerator({ mode: creativeProviderConfig.mode });
  const syntheticGuideRenderer = new SharpSyntheticGuideAdapter();

  const dispatcher =
    deps.dispatcher ??
    new InProcessMockupDispatcher(
      createCreativeStudioActivities({
        artworkRepository,
        mockupRepository,
        studioBlankBaseRepository,
        referencePhotoRepository,
        printSpecRepository,
        objectStorage,
        compositor,
        aiGenerator,
        syntheticGuideRenderer,
      }),
    );

  void app.register(multipart, {
    limits: {
      fileSize: Math.max(MAX_ARTWORK_BYTES, MAX_PRINT_SPEC_BYTES) + 1024,
      files: 1,
    },
  });

  const listProfiles = new ListPrintProfilesUseCase();
  const resolveProfiles = new ResolvePrintProfilesUseCase();
  const parsePrintSpec = new ParsePrintSpecDocumentUseCase(
    printSpecRepository,
    printSpecExtractor,
    objectStorage,
  );
  const getPrintSpec = new GetPrintSpecDocumentUseCase(printSpecRepository, objectStorage);
  const listPrintSpecs = new ListPrintSpecsUseCase(printSpecRepository);
  const suggestPrintSpecs = new SuggestPrintSpecDocumentsUseCase(printSpecRepository);
  const generateCalibrationGrid = new GenerateCalibrationGridUseCase(
    calibrationGridRenderer,
    objectStorage,
  );
  const uploadReferencePhoto = new UploadProductReferencePhotoUseCase(
    referencePhotoRepository,
    imageProcessor,
    objectStorage,
  );
  const listReferencePhotos = new ListProductReferencePhotosUseCase(referencePhotoRepository);
  const getReferencePhoto = new GetProductReferencePhotoUseCase(
    referencePhotoRepository,
    objectStorage,
  );
  const deleteReferencePhoto = new DeleteProductReferencePhotoUseCase(referencePhotoRepository);
  const synthesizePatternedBlank = new SynthesizePatternedBlankUseCase(
    referencePhotoRepository,
    objectStorage,
    aiGenerator,
    creativeProviderConfig.mode,
  );
  const generateGuidedPreview = new GenerateGuidedMockupPreviewUseCase(
    artworkRepository,
    referencePhotoRepository,
    printSpecRepository,
    objectStorage,
    aiGenerator,
    creativeProviderConfig.mode,
    syntheticGuideRenderer,
  );
  const listStudioBases = new ListStudioBasesUseCase(studioBlankBaseRepository);
  const uploadStudioBlankBase = new UploadStudioBlankBaseUseCase(
    studioBlankBaseRepository,
    blankCalibrator,
    objectStorage,
  );
  const getStudioBlankBase = new GetStudioBlankBaseUseCase(
    studioBlankBaseRepository,
    objectStorage,
  );
  const updateStudioBlankCalibration = new UpdateStudioBlankCalibrationUseCase(
    studioBlankBaseRepository,
  );
  const previewStudioBlankBase = new PreviewStudioBlankBaseUseCase(
    studioBlankBaseRepository,
    artworkRepository,
    objectStorage,
    compositor,
  );
  const deleteStudioBlankBase = new DeleteStudioBlankBaseUseCase(studioBlankBaseRepository);
  const getStudioBlankReadiness = new GetStudioBlankReadinessUseCase(studioBlankBaseRepository);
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
  const adminOnly = createFastifyAuthGuard({
    ...baseAuthConfig,
    allowedRoles: ['admin'],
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

  app.get<{
    Querystring: {
      category?: string;
      blankFamilyKey?: string;
      view?: string;
      textilePattern?: string;
    };
  }>(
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
      const rawPattern = request.query.textilePattern?.trim();
      if (rawPattern && !VALID_TEXTILE_PATTERNS.has(rawPattern as TextilePattern)) {
        return reply.status(400).send({
          code: 'INVALID_TEXTILE_PATTERN',
          message: `Unsupported textilePattern: ${rawPattern}`,
        });
      }
      const items = await listStudioBases.execute({
        ...(rawCat ? { category: rawCat as BlankCategory } : {}),
        ...(request.query.blankFamilyKey?.trim()
          ? { blankFamilyKey: request.query.blankFamilyKey.trim() }
          : {}),
        ...(request.query.view?.trim() ? { view: request.query.view.trim() } : {}),
        ...(rawPattern ? { textilePattern: rawPattern as TextilePattern } : {}),
      });
      return reply.status(200).send({ items });
    },
  );

  app.post(
    '/v1/studio-bases',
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
      let filename = 'blank';
      let categoryRaw = '';
      let view = 'front';
      let title = '';
      let blankFamilyKey = '';
      let textilePatternRaw = '';
      let tintModeRaw = '';
      let colorSlug: string | undefined;
      let printZoneRaw: string | undefined;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileBytes = await part.toBuffer();
          declaredMimeType = part.mimetype;
          filename = part.filename || 'blank';
        } else if (typeof part.value === 'string') {
          const val = part.value.trim();
          if (part.fieldname === 'category') categoryRaw = val;
          else if (part.fieldname === 'view' && val) view = val;
          else if (part.fieldname === 'title') title = val;
          else if (part.fieldname === 'blankFamilyKey') blankFamilyKey = val;
          else if (part.fieldname === 'textilePattern') textilePatternRaw = val;
          else if (part.fieldname === 'tintMode') tintModeRaw = val;
          else if (part.fieldname === 'colorSlug' && val) colorSlug = val;
          else if (part.fieldname === 'printZone' && val) printZoneRaw = val;
        }
      }

      if (!fileBytes) {
        return reply.status(400).send({
          code: 'MISSING_FILE',
          message: 'Multipart form must include a file field.',
        });
      }
      if (!VALID_CATEGORIES.has(categoryRaw as BlankCategory)) {
        return reply.status(400).send({
          code: 'INVALID_CATEGORY',
          message: `Unsupported category: ${categoryRaw || 'missing'}`,
        });
      }
      if (!VALID_TEXTILE_PATTERNS.has(textilePatternRaw as TextilePattern)) {
        return reply.status(400).send({
          code: 'INVALID_TEXTILE_PATTERN',
          message: `Unsupported textilePattern: ${textilePatternRaw || 'missing'}`,
        });
      }
      if (!VALID_TINT_MODES.has(tintModeRaw as BlankTintMode)) {
        return reply.status(400).send({
          code: 'INVALID_TINT_MODE',
          message: `Unsupported tintMode: ${tintModeRaw || 'missing'}`,
        });
      }

      let printZone: StudioPrintZoneDto | undefined;
      if (printZoneRaw) {
        try {
          const parsed = JSON.parse(printZoneRaw) as Partial<StudioPrintZoneDto>;
          if (
            typeof parsed.xPx !== 'number' ||
            typeof parsed.yPx !== 'number' ||
            typeof parsed.widthPx !== 'number' ||
            typeof parsed.heightPx !== 'number'
          ) {
            throw new Error('Missing numeric printZone fields.');
          }
          printZone = {
            xPx: Math.round(parsed.xPx),
            yPx: Math.round(parsed.yPx),
            widthPx: Math.round(parsed.widthPx),
            heightPx: Math.round(parsed.heightPx),
            rotationDeg: typeof parsed.rotationDeg === 'number' ? parsed.rotationDeg : 0,
          };
        } catch {
          return reply.status(400).send({
            code: 'INVALID_PRINT_ZONE',
            message: 'printZone must be valid JSON with xPx, yPx, widthPx, heightPx.',
          });
        }
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await uploadStudioBlankBase.execute({
        fileBytes,
        ...(declaredMimeType !== undefined ? { declaredMimeType } : {}),
        category: categoryRaw as BlankCategory,
        view,
        title: title || filename.replace(/\.[^.]+$/, '') || 'Studio Blank Base',
        blankFamilyKey,
        textilePattern: textilePatternRaw as TextilePattern,
        tintMode: tintModeRaw as BlankTintMode,
        ...(colorSlug !== undefined ? { colorSlug } : {}),
        ...(printZone !== undefined ? { printZone } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        createdBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'INVALID_BLANK_BACKGROUND' ||
                result.error.code === 'INVALID_BLANK_DIMENSIONS'
              ? 422
              : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(result.value.replayed ? 200 : 201).send(result.value.blankBase);
    },
  );

  app.post(
    '/v1/studio-bases/readiness',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const validation = validateBlankFamilyReadinessRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed BlankFamilyReadinessRequest schema validation.',
        });
      }
      const response = await getStudioBlankReadiness.execute(validation.data);
      return reply.status(200).send(response);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/studio-bases/:id',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getStudioBlankBase.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Params: { id: string }; Querystring: { layer?: string } }>(
    '/v1/studio-bases/:id/image',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const rawLayer = request.query.layer?.trim() || 'base';
      if (!VALID_BLANK_LAYERS.has(rawLayer as BlankAssetLayer)) {
        return reply.status(400).send({
          code: 'INVALID_BLANK_LAYER',
          message: `Unsupported layer: ${rawLayer}`,
        });
      }
      const result = await getStudioBlankBase.getLayerBinary(
        request.params.id,
        rawLayer as BlankAssetLayer,
      );
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.object.contentType)
        .header(
          'etag',
          `"${result.value.base.id}-v${result.value.base.calibrationVersion ?? 1}-${rawLayer}"`,
        )
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.object.body));
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/v1/studio-bases/:id/calibration',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validateUpdateStudioBlankCalibrationRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateStudioBlankCalibrationRequest schema validation.',
        });
      }
      const result = await updateStudioBlankCalibration.execute(
        request.params.id,
        validation.data,
      );
      if (!result.ok) {
        const status = result.error.code === 'STUDIO_BLANK_NOT_FOUND' ? 404 : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/studio-bases/:id/preview',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validatePreviewStudioBlankRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed PreviewStudioBlankRequest schema validation.',
        });
      }
      const result = await previewStudioBlankBase.execute(request.params.id, validation.data);
      if (!result.ok) {
        const status =
          result.error.code === 'STUDIO_BLANK_NOT_FOUND' ||
          result.error.code === 'ARTWORK_PACKAGE_NOT_FOUND'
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

  app.delete<{ Params: { id: string } }>(
    '/v1/studio-bases/:id',
    { preHandler: adminOnly },
    async (request, reply) => {
      const result = await deleteStudioBlankBase.execute(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(204).send();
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
    Querystring: {
      offerId?: string;
      bundleItemId?: string;
      artworkPackageId?: string;
      jobId?: string;
      latestOnly?: string | boolean;
    };
  }>('/v1/mockups', { preHandler: viewerOrAbove }, async (request) => {
    const latestOnly =
      request.query.latestOnly === true ||
      request.query.latestOnly === 'true' ||
      request.query.latestOnly === '1';
    const items = await listMockups.execute({
      ...(request.query.offerId ? { offerId: request.query.offerId } : {}),
      ...(request.query.bundleItemId ? { bundleItemId: request.query.bundleItemId } : {}),
      ...(request.query.artworkPackageId
        ? { artworkPackageId: request.query.artworkPackageId }
        : {}),
      ...(request.query.jobId ? { jobId: request.query.jobId } : {}),
      ...(latestOnly ? { latestOnly: true } : {}),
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

  app.post(
    '/v1/print-specs/parse',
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
      let filename = 'print-spec';
      let categoryRaw: string | undefined;
      let placementRaw: string | undefined;
      let manufacturerRaw: string | undefined;
      let manufacturerSkuRaw: string | undefined;
      let catalogUidRaw: string | undefined;
      let blankFamilyKeyRaw: string | undefined;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileBytes = await part.toBuffer();
          declaredMimeType = part.mimetype;
          filename = part.filename || 'print-spec';
        } else if (typeof part.value === 'string') {
          const val = part.value.trim();
          if (part.fieldname === 'category' && val) categoryRaw = val;
          else if (part.fieldname === 'placement' && val) placementRaw = val;
          else if (part.fieldname === 'manufacturer' && val) manufacturerRaw = val;
          else if (part.fieldname === 'manufacturerSku' && val) manufacturerSkuRaw = val;
          else if (part.fieldname === 'catalogUid' && val) catalogUidRaw = val;
          else if (part.fieldname === 'blankFamilyKey' && val) blankFamilyKeyRaw = val;
        }
      }

      if (!fileBytes) {
        return reply.status(400).send({
          code: 'MISSING_FILE',
          message: 'Multipart form must include a file field.',
        });
      }
      if (categoryRaw && !VALID_CATEGORIES.has(categoryRaw as BlankCategory)) {
        return reply.status(400).send({
          code: 'INVALID_CATEGORY',
          message: `Unsupported category: ${categoryRaw}`,
        });
      }
      if (placementRaw && !VALID_PLACEMENTS.has(placementRaw as PrintPlacement)) {
        return reply.status(400).send({
          code: 'INVALID_PLACEMENT',
          message: `Unsupported placement: ${placementRaw}`,
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await parsePrintSpec.execute({
        fileBytes,
        filename,
        ...(declaredMimeType !== undefined ? { declaredMimeType } : {}),
        ...(categoryRaw ? { category: categoryRaw as BlankCategory } : {}),
        ...(placementRaw ? { placementHint: placementRaw as PrintPlacement } : {}),
        ...(manufacturerRaw ? { manufacturer: manufacturerRaw } : {}),
        ...(manufacturerSkuRaw ? { manufacturerSku: manufacturerSkuRaw } : {}),
        ...(catalogUidRaw ? { catalogUid: catalogUidRaw } : {}),
        ...(blankFamilyKeyRaw ? { blankFamilyKey: blankFamilyKeyRaw } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        createdBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'INVALID_PRINT_SPEC'
              ? 422
              : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(result.value.replayed ? 200 : 201).send(result.value.document);
    },
  );

  app.get<{
    Querystring: {
      category?: string;
      manufacturer?: string;
      manufacturerSku?: string;
      catalogUid?: string;
      blankFamilyKey?: string;
      placement?: string;
      widthInches?: string;
      heightInches?: string;
      limit?: string;
    };
  }>(
    '/v1/print-specs/suggestions',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const q = request.query;
      let category: BlankCategory | null = null;
      if (q.category?.trim()) {
        const trimmed = q.category.trim() as BlankCategory;
        if (!VALID_CATEGORIES.has(trimmed)) {
          return reply.status(400).send({
            code: 'INVALID_CATEGORY',
            message: `Unsupported category: ${q.category}`,
          });
        }
        category = trimmed;
      }

      let placement: PrintPlacement | null = null;
      if (q.placement?.trim()) {
        const trimmed = q.placement.trim() as PrintPlacement;
        if (!VALID_PLACEMENTS.has(trimmed)) {
          return reply.status(400).send({
            code: 'INVALID_PLACEMENT',
            message: `Unsupported placement: ${q.placement}`,
          });
        }
        placement = trimmed;
      }

      let widthInches: number | null = null;
      if (q.widthInches?.trim()) {
        const parsed = Number(q.widthInches);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return reply.status(400).send({
            code: 'INVALID_DIMENSIONS',
            message: 'widthInches must be a positive number.',
          });
        }
        widthInches = parsed;
      }

      let heightInches: number | null = null;
      if (q.heightInches?.trim()) {
        const parsed = Number(q.heightInches);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return reply.status(400).send({
            code: 'INVALID_DIMENSIONS',
            message: 'heightInches must be a positive number.',
          });
        }
        heightInches = parsed;
      }

      let limit: number | null = null;
      if (q.limit?.trim()) {
        const parsed = Number(q.limit);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 25) {
          return reply.status(400).send({
            code: 'INVALID_LIMIT',
            message: 'limit must be an integer between 1 and 25.',
          });
        }
        limit = parsed;
      }

      const suggestions = await suggestPrintSpecs.execute({
        category,
        manufacturer: q.manufacturer ?? null,
        manufacturerSku: q.manufacturerSku ?? null,
        catalogUid: q.catalogUid ?? null,
        blankFamilyKey: q.blankFamilyKey ?? null,
        placement,
        widthInches,
        heightInches,
        limit,
      });
      return reply.status(200).send(suggestions);
    },
  );

  app.post(
    '/v1/print-specs/calibration-grid',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validateGenerateCalibrationGridRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed GenerateCalibrationGridRequest schema validation.',
          details: validation.errors,
        });
      }

      const result = await generateCalibrationGrid.execute(validation.data);
      if (!result.ok) {
        const status = result.error.code === 'CALIBRATION_GRID_TOO_LARGE' ? 422 : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Params: { contentHash: string } }>(
    '/v1/print-specs/calibration-grid/:contentHash/image',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await generateCalibrationGrid.getImageBytes(request.params.contentHash);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.contentType)
        .header('etag', result.value.etag)
        .header('cache-control', 'private, max-age=31536000, immutable')
        .status(200)
        .send(Buffer.from(result.value.bytes));
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/print-specs/:id',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getPrintSpec.execute(request.params.id);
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
    '/v1/print-specs/:id/preview',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getPrintSpec.getPreviewBytes(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.contentType)
        .header('etag', result.value.etag)
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.bytes));
    },
  );

  app.get<{ Querystring: { ids?: string } }>(
    '/v1/print-specs',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const ids = request.query.ids
        ? request.query.ids
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
      const items = await listPrintSpecs.execute(ids && ids.length > 0 ? { ids } : undefined);
      return reply.status(200).send({ items });
    },
  );

  app.get<{
    Querystring: {
      blankFamilyKey?: string;
      view?: string;
      ids?: string;
      colorSlug?: string;
      photoRole?: string;
    };
  }>(
    '/v1/reference-photos',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const ids = request.query.ids
        ? request.query.ids
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
      const roleRaw = request.query.photoRole?.trim().toUpperCase();
      const photoRole =
        roleRaw && VALID_REFERENCE_ROLES.has(roleRaw as ReferencePhotoRole)
          ? (roleRaw as ReferencePhotoRole)
          : undefined;
      const items = await listReferencePhotos.execute({
        ...(request.query.blankFamilyKey?.trim()
          ? { blankFamilyKey: request.query.blankFamilyKey.trim() }
          : {}),
        ...(request.query.view?.trim() ? { view: request.query.view.trim() } : {}),
        ...(ids && ids.length > 0 ? { ids } : {}),
        ...(request.query.colorSlug?.trim() ? { colorSlug: request.query.colorSlug.trim() } : {}),
        ...(photoRole ? { photoRole } : {}),
      });
      return reply.status(200).send({ items });
    },
  );

  app.post(
    '/v1/reference-photos',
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
      let filename = 'reference-photo';
      let categoryRaw = '';
      let view = 'front';
      let label = '';
      let blankFamilyKey = '';
      let notes: string | undefined;
      let colorSlug: string | undefined;
      let textilePatternRaw = '';
      let patternSubtypeRaw = '';
      let photoRoleRaw = '';

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileBytes = await part.toBuffer();
          declaredMimeType = part.mimetype;
          filename = part.filename || 'reference-photo';
        } else if (typeof part.value === 'string') {
          const val = part.value.trim();
          if (part.fieldname === 'category') categoryRaw = val;
          else if (part.fieldname === 'view' && val) view = val;
          else if (part.fieldname === 'label') label = val;
          else if (part.fieldname === 'blankFamilyKey') blankFamilyKey = val;
          else if (part.fieldname === 'notes' && val) notes = val;
          else if (part.fieldname === 'colorSlug' && val) colorSlug = val;
          else if (part.fieldname === 'textilePattern' && val) textilePatternRaw = val;
          else if (part.fieldname === 'patternSubtype' && val) patternSubtypeRaw = val;
          else if (part.fieldname === 'photoRole' && val) photoRoleRaw = val;
        }
      }

      if (!fileBytes) {
        return reply.status(400).send({
          code: 'MISSING_FILE',
          message: 'Multipart form must include a file field.',
        });
      }
      if (!VALID_CATEGORIES.has(categoryRaw as BlankCategory)) {
        return reply.status(400).send({
          code: 'INVALID_CATEGORY',
          message: `Unsupported category: ${categoryRaw || 'missing'}`,
        });
      }
      if (textilePatternRaw && !VALID_TEXTILE_PATTERNS.has(textilePatternRaw as TextilePattern)) {
        return reply.status(400).send({
          code: 'INVALID_TEXTILE_PATTERN',
          message: `Unsupported textilePattern: ${textilePatternRaw}`,
        });
      }
      if (
        patternSubtypeRaw &&
        !VALID_PATTERN_SUBTYPES.has(patternSubtypeRaw as PatternSubtype)
      ) {
        return reply.status(400).send({
          code: 'INVALID_PATTERN_SUBTYPE',
          message: `Unsupported patternSubtype: ${patternSubtypeRaw}`,
        });
      }
      if (photoRoleRaw && !VALID_REFERENCE_ROLES.has(photoRoleRaw as ReferencePhotoRole)) {
        return reply.status(400).send({
          code: 'INVALID_PHOTO_ROLE',
          message: `Unsupported photoRole: ${photoRoleRaw}`,
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await uploadReferencePhoto.execute({
        fileBytes,
        ...(declaredMimeType !== undefined ? { declaredMimeType } : {}),
        blankFamilyKey,
        category: categoryRaw as BlankCategory,
        view,
        label: label || filename.replace(/\.[^.]+$/, '') || 'Product Reference Photo',
        ...(notes !== undefined ? { notes } : {}),
        ...(colorSlug !== undefined ? { colorSlug } : {}),
        ...(textilePatternRaw ? { textilePattern: textilePatternRaw as TextilePattern } : {}),
        ...(patternSubtypeRaw ? { patternSubtype: patternSubtypeRaw as PatternSubtype } : {}),
        ...(photoRoleRaw ? { photoRole: photoRoleRaw as ReferencePhotoRole } : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        createdBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'INVALID_IMAGE_DIMENSIONS' ||
                result.error.code === 'UNSUPPORTED_IMAGE_MIME' ||
                result.error.code === 'IMAGE_TOO_LARGE'
              ? 422
              : 400;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(result.value.replayed ? 200 : 201).send(result.value.photo);
    },
  );

  app.post(
    '/v1/reference-photos/synthesize',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validateSynthesizePatternedBlankRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed SynthesizePatternedBlankRequest schema validation.',
        });
      }

      const rawIdem = request.headers['idempotency-key'];
      const idempotencyKey = typeof rawIdem === 'string' ? rawIdem : undefined;

      const result = await synthesizePatternedBlank.execute({
        request: validation.data,
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        createdBy: request.actor?.sub ?? 'unknown',
      });

      if (!result.ok) {
        const status =
          result.error.code === 'IDEMPOTENCY_KEY_CONFLICT'
            ? 409
            : result.error.code === 'REFERENCE_PHOTO_NOT_FOUND'
              ? 404
              : result.error.code === 'COLOR_SLUG_REQUIRED'
                ? 400
                : 422;
        return reply.status(status).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(result.value.replayed ? 200 : 201).send(result.value);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/v1/reference-photos/:id',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getReferencePhoto.execute(request.params.id);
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
    '/v1/reference-photos/:id/image',
    { preHandler: viewerOrAbove },
    async (request, reply) => {
      const result = await getReferencePhoto.getImageBinary(request.params.id);
      if (!result.ok) {
        return reply.status(404).send({
          code: result.error.code,
          message: result.error.message,
        });
      }
      return reply
        .header('content-type', result.value.object.contentType)
        .header('etag', `"${result.value.photo.contentHash}"`)
        .header('cache-control', 'private, max-age=3600')
        .status(200)
        .send(Buffer.from(result.value.object.body));
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/reference-photos/:id',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const result = await deleteReferencePhoto.execute(request.params.id);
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
    '/v1/mockups/guided-preview',
    { preHandler: operatorOrAbove },
    async (request, reply) => {
      const validation = validateGenerateGuidedMockupPreviewRequest(request.body ?? {});
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed GenerateGuidedMockupPreviewRequest schema validation.',
        });
      }

      const result = await generateGuidedPreview.execute(validation.data);
      if (!result.ok) {
        const status =
          result.error.code === 'INVALID_VISUAL_CALIBRATION'
            ? 400
            : result.error.code === 'ARTWORK_PACKAGE_NOT_FOUND' ||
                result.error.code === 'REFERENCE_PHOTO_NOT_FOUND'
              ? 404
              : 422;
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
