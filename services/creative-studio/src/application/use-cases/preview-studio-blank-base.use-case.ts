import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  PreviewStudioBlankRequest,
  PreviewStudioBlankResponseDto,
  StudioBlankBaseDto,
} from '@cilqe/generated-types';
import { STUDIO_BLANK_BASES } from '../../domain/entities/studio-blank-base.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupCompositorPort } from '../../domain/ports/mockup-compositor.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

const SAMPLE_ARTWORK_SVG = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
    <rect x="24" y="24" width="552" height="752" rx="28" fill="#0f172a" fill-opacity="0.88" stroke="#e2e8f0" stroke-width="8"/>
    <circle cx="300" cy="310" r="140" fill="#38bdf8"/>
    <path d="M180,560 L300,420 L420,560 Z" fill="#f8fafc"/>
    <text x="300" y="660" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="700" fill="#f8fafc">CILQE SAMPLE</text>
  </svg>`,
  'utf8',
);

export class PreviewStudioBlankBaseUseCase {
  public constructor(
    private readonly blankRepository: StudioBlankBaseRepository,
    private readonly artworkRepository: ArtworkPackageRepository,
    private readonly objectStorage: ObjectStoragePort,
    private readonly compositor: MockupCompositorPort,
  ) {}

  public async execute(
    id: string,
    request: PreviewStudioBlankRequest,
  ): Promise<Result<PreviewStudioBlankResponseDto>> {
    const base =
      (await this.blankRepository.findById(id)) ??
      STUDIO_BLANK_BASES.find((b) => b.id === id) ??
      null;

    if (!base) {
      return err(
        new DomainError('STUDIO_BLANK_NOT_FOUND', `StudioBlankBase ${id} was not found.`),
      );
    }

    let artworkBytes: Uint8Array = SAMPLE_ARTWORK_SVG;
    if (request.artworkPackageId) {
      const pkg = await this.artworkRepository.findById(request.artworkPackageId);
      if (!pkg) {
        return err(
          new DomainError(
            'ARTWORK_PACKAGE_NOT_FOUND',
            `ArtworkPackage ${request.artworkPackageId} was not found.`,
          ),
        );
      }
      const stored = await this.objectStorage.getObject(pkg.storageKey);
      if (!stored) {
        return err(
          new DomainError(
            'ARTWORK_OBJECT_MISSING',
            `Stored artwork object ${pkg.storageKey} missing.`,
          ),
        );
      }
      artworkBytes = stored.body;
    }

    const previewBase: StudioBlankBaseDto = {
      ...base,
      ...(request.printZone !== undefined ? { printZone: request.printZone } : {}),
      ...(request.geometryCalibration !== undefined
        ? { geometryCalibration: request.geometryCalibration }
        : {}),
    };

    const rendered = await this.compositor.renderStudioComposite({
      studioBase: previewBase,
      colorHex: request.colorHex,
      artworkBytes,
      xOffsetPx: request.xOffsetPx ?? 0,
      yOffsetPx: request.yOffsetPx ?? 0,
      scale: request.scale ?? 1.0,
    });

    const warning =
      previewBase.tintMode === 'NONE'
        ? 'Exact colorway photo (tintMode=NONE): preview renders original garment colors without recoloring.'
        : null;

    return ok({
      previewBase64: Buffer.from(rendered.bytes).toString('base64'),
      mimeType: rendered.mimeType,
      widthPx: rendered.widthPx,
      heightPx: rendered.heightPx,
      resolvedTintMode: previewBase.tintMode ?? 'SVG',
      warning,
    });
  }
}
