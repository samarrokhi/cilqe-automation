import type {
  BlankCategory,
  PrintPlacement,
  PrintSpecExtractedAreaDto,
  PrintSpecParseConfidence,
} from '@cilqe/generated-types';

export interface ParsePrintSpecInput {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly declaredMimeType?: string;
  readonly category?: BlankCategory;
  readonly placementHint?: PrintPlacement;
}

export interface ExtractedPrintSpecResult {
  readonly contentHash: string;
  readonly sourceExtension: 'pdf' | 'png' | 'jpg' | 'webp';
  readonly sourceMimeType: string;
  readonly pageCount: number;
  readonly previewPngBytes: Uint8Array;
  readonly detectedAreas: PrintSpecExtractedAreaDto[];
  readonly confidence: PrintSpecParseConfidence;
  readonly parserNotes: string[];
}

export interface PrintSpecExtractorPort {
  parsePrintSpec(input: ParsePrintSpecInput): Promise<ExtractedPrintSpecResult>;
}
