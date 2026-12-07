import type {
  BlankCategory,
  MockupScenePreset,
  PrintPlacement,
  TextilePattern,
} from '@cilqe/generated-types';
import type { RenderedImageResult } from './mockup-compositor.port.js';

export interface GenerateAiLifestyleInput {
  readonly category: BlankCategory;
  readonly colorHex: string;
  readonly colorName?: string;
  readonly textilePattern?: TextilePattern;
  readonly view: string;
  readonly scenePreset: MockupScenePreset;
  readonly studioCompositeBytes: Uint8Array;
  readonly artworkBytes?: Uint8Array;
  readonly artworkMimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}

export interface GuidedReferenceImageInput {
  readonly bytes: Uint8Array;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly view: string;
  readonly label: string;
  readonly notes?: string | null;
}

export interface GuidedPrintGuideInput {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly previewPngBytes?: Uint8Array;
  readonly filename: string;
  readonly summary: string;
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
  readonly textilePattern?: TextilePattern;
  readonly scenePreset?: MockupScenePreset | null;
  readonly customPrompt?: string;
}

export interface AiMockupGeneratorPort {
  generateLifestyleScene(input: GenerateAiLifestyleInput): Promise<RenderedImageResult>;
  generateGuidedMockup(input: GenerateGuidedMockupInput): Promise<RenderedImageResult>;
}
