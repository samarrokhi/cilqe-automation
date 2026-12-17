import type {
  BlankCategory,
  ColorwayContrastSpecDto,
  GuidedOutputQuality,
  MockupScenePreset,
  PatternSubtype,
  PrintPlacement,
  PrintSpecProvenance,
  PrintZoneVisualCalibrationDto,
  TextilePattern,
} from '@cilqe/generated-types';
import type { GuidedColorResolutionMode } from '../entities/product-reference-photo.js';
import type { RenderedImageResult } from './mockup-compositor.port.js';

export interface GenerateAiLifestyleInput {
  readonly category: BlankCategory;
  readonly colorHex: string;
  readonly colorName?: string;
  readonly colorSlug?: string;
  readonly textilePattern?: TextilePattern;
  readonly patternSubtype?: PatternSubtype;
  readonly contrastSpec?: ColorwayContrastSpecDto;
  readonly view: string;
  readonly scenePreset: MockupScenePreset;
  readonly studioCompositeBytes: Uint8Array;
  readonly artworkBytes?: Uint8Array;
  readonly artworkMimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly outputQuality?: GuidedOutputQuality;
}

export interface GuidedReferenceImageInput {
  readonly bytes: Uint8Array;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly view: string;
  readonly label: string;
  readonly notes?: string | null;
}

export interface GuidedPatternSwatchInput {
  readonly bytes: Uint8Array;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly label: string;
}

export interface GuidedPrintGuideInput {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly previewPngBytes?: Uint8Array;
  readonly filename: string;
  readonly summary: string;
  readonly isSynthetic?: boolean;
}

export interface GenerateGuidedMockupInput {
  readonly category: BlankCategory;
  readonly view: string;
  readonly placement: PrintPlacement;
  readonly artworkBytes: Uint8Array;
  readonly artworkMimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly referencePhotos: readonly GuidedReferenceImageInput[];
  readonly printGuides: readonly GuidedPrintGuideInput[];
  readonly widthInches?: number;
  readonly heightInches?: number;
  readonly placementNotes?: string | null;
  readonly colorHex?: string;
  readonly colorName?: string;
  readonly colorSlug?: string;
  readonly textilePattern?: TextilePattern;
  readonly patternSubtype?: PatternSubtype;
  readonly contrastSpec?: ColorwayContrastSpecDto;
  readonly patternSwatch?: GuidedPatternSwatchInput | null;
  readonly skipRecolor?: boolean;
  readonly resolutionMode?: GuidedColorResolutionMode;
  readonly outputQuality?: GuidedOutputQuality;
  readonly scenePreset?: MockupScenePreset | null;
  readonly customPrompt?: string;
  readonly specProvenance?: PrintSpecProvenance;
  readonly visualCalibration?: PrintZoneVisualCalibrationDto | null;
}

export interface SynthesizePatternedBlankPortInput {
  readonly category: BlankCategory;
  readonly view: string;
  readonly basePhoto: GuidedReferenceImageInput;
  readonly patternSwatch?: GuidedPatternSwatchInput | null;
  readonly colorSlug: string;
  readonly colorName: string;
  readonly colorHex?: string;
  readonly textilePattern: TextilePattern;
  readonly patternSubtype?: PatternSubtype;
  readonly contrastSpec?: ColorwayContrastSpecDto;
  readonly outputQuality?: GuidedOutputQuality;
  readonly customPrompt?: string;
}

export interface AiMockupGeneratorPort {
  generateLifestyleScene(input: GenerateAiLifestyleInput): Promise<RenderedImageResult>;
  generateGuidedMockup(input: GenerateGuidedMockupInput): Promise<RenderedImageResult>;
  synthesizePatternedBlank(input: SynthesizePatternedBlankPortInput): Promise<RenderedImageResult>;
}
