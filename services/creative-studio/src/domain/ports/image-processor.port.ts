export interface InspectedImageResult {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly hasAlpha: boolean;
  readonly colorSpace: string;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly contentHash: string;
  readonly normalizedBytes: Uint8Array;
  readonly thumbnailWebpBytes: Uint8Array;
}

export interface ImageProcessorPort {
  inspectAndNormalize(bytes: Uint8Array, declaredMimeType?: string): Promise<InspectedImageResult>;
}
