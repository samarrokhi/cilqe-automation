import type { PreviewAssetDto, ProviderId } from '@cilqe/generated-types';

export interface MirrorPreviewInput {
  readonly provider: ProviderId;
  readonly externalTemplateId: string;
  readonly sourceUrl: string | null;
}

export interface AssetMirrorPort {
  mirrorPreviewImage(input: MirrorPreviewInput): Promise<PreviewAssetDto | null>;
}
