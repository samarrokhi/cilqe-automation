import type {
  BlankCategory,
  PrintPlacement,
  PrintZoneVisualCalibrationDto,
} from '@cilqe/generated-types';

export interface RenderSyntheticGuideInput {
  readonly referencePhotoBytes: Uint8Array;
  readonly category: BlankCategory;
  readonly placement: PrintPlacement;
  readonly visualCalibration: PrintZoneVisualCalibrationDto;
  readonly widthInches?: number;
  readonly heightInches?: number;
}

export interface RenderedSyntheticGuide {
  readonly pngBytes: Uint8Array;
  readonly summary: string;
}

export interface SyntheticGuideRendererPort {
  renderSyntheticGuide(input: RenderSyntheticGuideInput): Promise<RenderedSyntheticGuide>;
}
