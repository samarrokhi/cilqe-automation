import {
  DomainError,
  buildProviderIdempotencyKey,
  computeCanonicalSha256,
  err,
  ok,
  validatePrintZoneVisualCalibration,
  type Result,
} from '@cilqe/domain-primitives';
import type { CreateMockupRenderJobRequest, MockupRenderJobDto } from '@cilqe/generated-types';
import { MockupRenderJob } from '../../domain/entities/mockup-render-job.js';
import { evaluateArtworkPreflight, findPrintProfile } from '../../domain/entities/print-profile.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';

export interface StartMockupRenderJobInput {
  readonly request: CreateMockupRenderJobRequest;
  readonly idempotencyKey?: string;
  readonly requestedBy: string;
}

export class StartMockupRenderJobUseCase {
  public constructor(
    private readonly artworkRepository: ArtworkPackageRepository,
    private readonly mockupRepository: MockupRepository,
    private readonly dispatcher: MockupJobDispatcherPort,
  ) {}

  public async execute(input: StartMockupRenderJobInput): Promise<Result<MockupRenderJobDto>> {
    const req = input.request;
    if (req.visualCalibration) {
      const calValidation = validatePrintZoneVisualCalibration(req.visualCalibration);
      if (!calValidation.ok) {
        return err(new DomainError(calValidation.code, calValidation.message));
      }
    }
    const requestHash = computeCanonicalSha256(req);
    const jobId = globalThis.crypto.randomUUID();
    const idempotencyKey =
      input.idempotencyKey?.trim() ||
      buildProviderIdempotencyKey({
        provider: 'creative-studio',
        operation: 'mockup-job',
        entityId: `${req.targetType}:${req.targetId}:${requestHash.slice(0, 12)}`,
      });

    const existing = await this.mockupRepository.findJobByIdempotencyKey(idempotencyKey);
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return err(
          new DomainError(
            'IDEMPOTENCY_KEY_CONFLICT',
            'Idempotency-Key was already used with a different mockup job payload.',
          ),
        );
      }
      return ok(existing.dto);
    }

    const artwork = await this.artworkRepository.findById(req.artworkPackageId);
    if (!artwork) {
      return err(
        new DomainError(
          'ARTWORK_PACKAGE_NOT_FOUND',
          `ArtworkPackage ${req.artworkPackageId} was not found.`,
        ),
      );
    }

    let resolvedWidthInches: number | undefined;
    let resolvedHeightInches: number | undefined;

    if (req.printProfile) {
      if (req.printProfile.id !== req.printProfileId) {
        return err(
          new DomainError(
            'PRINT_PROFILE_MISMATCH',
            `printProfile.id (${req.printProfile.id}) does not match printProfileId (${req.printProfileId}).`,
          ),
        );
      }
      resolvedWidthInches = req.printProfile.widthInches;
      resolvedHeightInches = req.printProfile.heightInches;
      const preflight = evaluateArtworkPreflight(
        {
          widthPx: artwork.widthPx,
          heightPx: artwork.heightPx,
          hasAlpha: artwork.hasAlpha,
          ...(artwork.hardBorderNearEdgeWarning !== undefined
            ? { hardBorderNearEdgeWarning: artwork.hardBorderNearEdgeWarning }
            : {}),
        },
        undefined,
        [req.printProfile],
        ...(req.specProvenance !== undefined
          ? [{ specProvenance: req.specProvenance }]
          : []),
      );
      if (!preflight.ok) return preflight;
      if (preflight.value.compatibleProfileIds.length === 0) {
        return err(
          new DomainError(
            'ARTWORK_INCOMPATIBLE_WITH_PROFILE',
            preflight.value.preflightChecks[0]?.reasons.join(' ') ||
              `ArtworkPackage ${artwork.id} is not compatible with print profile ${req.printProfile.id}.`,
            { preflightChecks: preflight.value.preflightChecks },
          ),
        );
      }
    } else {
      const profile = findPrintProfile(req.printProfileId);
      if (!profile) {
        return err(
          new DomainError(
            'PRINT_PROFILE_NOT_FOUND',
            `Unknown print profile: ${req.printProfileId}`,
          ),
        );
      }
      resolvedWidthInches = profile.widthInches;
      resolvedHeightInches = profile.heightInches;

      if (!artwork.compatibleProfileIds.includes(profile.id)) {
        return err(
          new DomainError(
            'ARTWORK_INCOMPATIBLE_WITH_PROFILE',
            `ArtworkPackage ${artwork.id} is not compatible with print profile ${profile.id}.`,
          ),
        );
      }
    }

    const workflowId = `mockup-render:${req.targetType}:${req.targetId}:${jobId}`;
    const pending = MockupRenderJob.createPending({
      jobId,
      workflowId,
      idempotencyKey,
      request: req,
      requestedBy: input.requestedBy,
    });
    if (!pending.ok) return pending;

    const jobDto = pending.value.toDto();
    await this.mockupRepository.createJob(jobDto, requestHash, req);

    const views = req.views && req.views.length > 0 ? req.views : [req.placement === 'back' ? 'back' : 'front'];
    await this.dispatcher.startMockupRender(workflowId, {
      jobId: jobDto.jobId,
      targetType: req.targetType,
      targetId: req.targetId,
      category: req.category,
      ...(req.blankFamilyKey ? { blankFamilyKey: req.blankFamilyKey } : {}),
      artworkPackageId: req.artworkPackageId,
      printProfileId: req.printProfileId,
      placement: req.placement,
      colors: req.colors,
      views,
      xOffsetPx: req.xOffsetPx ?? 0,
      yOffsetPx: req.yOffsetPx ?? 0,
      scale: req.scale ?? 1.0,
      aiScenePresets: req.aiScenePresets ?? [],
      ...(req.aiHeroColors && req.aiHeroColors.length > 0
        ? { aiHeroColors: req.aiHeroColors }
        : {}),
      ...(req.referencePhotoIds && req.referencePhotoIds.length > 0
        ? { referencePhotoIds: req.referencePhotoIds }
        : {}),
      ...(req.printSpecIds && req.printSpecIds.length > 0
        ? { printSpecIds: req.printSpecIds }
        : {}),
      ...(req.placementNotes ? { placementNotes: req.placementNotes } : {}),
      ...(resolvedWidthInches !== undefined ? { widthInches: resolvedWidthInches } : {}),
      ...(resolvedHeightInches !== undefined ? { heightInches: resolvedHeightInches } : {}),
      ...(req.useGuidedAi !== undefined ? { useGuidedAi: req.useGuidedAi } : {}),
      ...(req.specProvenance !== undefined ? { specProvenance: req.specProvenance } : {}),
      ...(req.visualCalibration !== undefined
        ? { visualCalibration: req.visualCalibration }
        : {}),
      requestedBy: input.requestedBy,
    });

    const latest = await this.mockupRepository.findJobById(jobDto.jobId);
    return ok(latest ?? jobDto);
  }
}
