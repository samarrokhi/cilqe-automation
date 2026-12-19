import type {
  BlankCategory,
  GuidedOutputQuality,
  TextilePattern,
} from '@cilqe/generated-types';

export type RelightAspectRatio = '4:5' | '3:4' | '2:3' | '1:1' | '4:3' | '3:2' | '16:9';

export interface RelightReferenceImage {
  readonly bytes: Uint8Array;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly label: string;
}

export interface RelightGarmentBlankInput {
  readonly photoBytes: Uint8Array;
  readonly photoMimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly additionalReferences?: readonly RelightReferenceImage[];
  readonly category: BlankCategory;
  readonly colorHex?: string;
  readonly colorName?: string;
  readonly textilePattern?: TextilePattern;
  readonly aspectRatio: RelightAspectRatio;
  readonly outputQuality?: GuidedOutputQuality;
  readonly customPrompt?: string;
  readonly promptOverride?: string;
}

export interface RelightGarmentBlankResult {
  readonly bytes: Uint8Array;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly widthPx: number;
  readonly heightPx: number;
  readonly modelUsed: string;
  readonly costUsd?: number;
}

export interface GarmentRelightPort {
  relightGarmentBlank(input: RelightGarmentBlankInput): Promise<RelightGarmentBlankResult>;
}
