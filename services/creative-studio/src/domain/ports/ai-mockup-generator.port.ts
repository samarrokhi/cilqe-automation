import type { BlankCategory, MockupScenePreset } from '@cilqe/generated-types';
import type { RenderedImageResult } from './mockup-compositor.port.js';

export interface GenerateAiLifestyleInput {
  readonly category: BlankCategory;
  readonly colorHex: string;
  readonly view: string;
  readonly scenePreset: MockupScenePreset;
  readonly studioCompositeBytes: Uint8Array;
}

export interface AiMockupGeneratorPort {
  generateLifestyleScene(input: GenerateAiLifestyleInput): Promise<RenderedImageResult>;
}
