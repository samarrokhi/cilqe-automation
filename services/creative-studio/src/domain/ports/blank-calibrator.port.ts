import type {
  BlankCategory,
  BlankGeometryCalibrationDto,
  StudioPrintZoneDto,
} from '@cilqe/generated-types';

export interface CalibrateBlankPhotoInput {
  readonly bytes: Uint8Array;
  readonly category: BlankCategory;
  readonly view: string;
  readonly declaredMimeType?: string;
}

export interface CalibratedBlankAssetPack {
  readonly contentHash: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly outputSizePx: number;
  readonly basePngBytes: Uint8Array;
  readonly maskPngBytes: Uint8Array;
  readonly displacementPngBytes: Uint8Array;
  readonly lightingPngBytes: Uint8Array;
  readonly defaultPrintZone: StudioPrintZoneDto;
  readonly geometryCalibration: BlankGeometryCalibrationDto;
}

export interface BlankCalibratorPort {
  calibrateBlankPhoto(input: CalibrateBlankPhotoInput): Promise<CalibratedBlankAssetPack>;
}
