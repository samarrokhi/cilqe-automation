import type {
  BlankCategory,
  PrintZoneVisualCalibrationDto,
} from '@cilqe/generated-types';

export interface GarmentCalibrationVisionInput {
  readonly photoBytes: Uint8Array;
  readonly photoMimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly category: BlankCategory;
  readonly visualCalibration?: PrintZoneVisualCalibrationDto | null;
}

export interface GarmentCalibrationLayers {
  readonly garmentAlphaPng: Uint8Array;
  readonly hairAlphaPng?: Uint8Array;
  readonly decontaminatedHairFgPng?: Uint8Array;
  readonly normalMapPng?: Uint8Array;
  readonly diffuseShadingPng?: Uint8Array;
  readonly isFlatLay: boolean;
  readonly sourceMedianL: number;
}

export interface GarmentCalibrationVisionPort {
  calibrateGarmentPhoto(input: GarmentCalibrationVisionInput): Promise<GarmentCalibrationLayers | null>;
}
