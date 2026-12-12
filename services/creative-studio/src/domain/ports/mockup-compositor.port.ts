import type { StudioBlankBaseDto, TextilePattern } from '@cilqe/generated-types';

export interface RenderStudioCompositeInput {
  readonly studioBase: StudioBlankBaseDto;
  readonly lightingSourceBase?: StudioBlankBaseDto;
  readonly patternSwatchBytes?: Uint8Array;
  readonly colorHex: string;
  readonly textilePattern?: TextilePattern;
  readonly artworkBytes: Uint8Array;
  readonly xOffsetPx: number;
  readonly yOffsetPx: number;
  readonly scale: number;
  readonly widthInches?: number;
  readonly heightInches?: number;
}

export interface RenderedImageResult {
  readonly bytes: Uint8Array;
  readonly contentHash: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly mimeType: 'image/webp';
}

export interface MockupCompositorPort {
  renderStudioComposite(input: RenderStudioCompositeInput): Promise<RenderedImageResult>;
}
