import type { ProviderMode } from '@cilqe/observability';
import type {
  GarmentCalibrationLayers,
  GarmentCalibrationVisionInput,
  GarmentCalibrationVisionPort,
} from '../../../domain/ports/garment-calibration-vision.port.js';

export interface HttpVisionCalibrationAdapterOptions {
  readonly mode: ProviderMode;
  readonly workerUrl?: string;
  readonly apiToken?: string;
  readonly timeoutMs?: number;
  readonly fetchFn?: typeof fetch;
}

interface VisionCalibrateResponseDto {
  readonly garmentAlphaPngBase64: string;
  readonly hairAlphaPngBase64?: string | null;
  readonly decontaminatedHairFgPngBase64?: string | null;
  readonly normalMapPngBase64?: string | null;
  readonly diffuseShadingPngBase64?: string | null;
  readonly isFlatLay?: boolean;
  readonly sourceMedianL?: number;
}

function decodeOptionalPng(b64?: string | null): Uint8Array | undefined {
  if (!b64 || b64.trim().length === 0) return undefined;
  return Buffer.from(b64, 'base64');
}

export class HttpVisionCalibrationAdapter implements GarmentCalibrationVisionPort {
  private readonly mode: ProviderMode;
  private readonly workerUrl: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  public constructor(options: HttpVisionCalibrationAdapterOptions) {
    this.mode = options.mode;
    this.workerUrl = (options.workerUrl ?? process.env.VISION_WORKER_URL ?? '')
      .trim()
      .replace(/\/+$/, '');
    this.apiToken = (options.apiToken ?? process.env.VISION_WORKER_TOKEN ?? '').trim();
    this.timeoutMs = options.timeoutMs ?? 45_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  public async calibrateGarmentPhoto(
    input: GarmentCalibrationVisionInput,
  ): Promise<GarmentCalibrationLayers | null> {
    if (this.mode === 'mock' || !this.workerUrl) {
      return null;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiToken) {
      headers.Authorization = `Bearer ${this.apiToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await this.fetchFn(`${this.workerUrl}/v1/calibrate`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: Buffer.from(input.photoBytes).toString('base64'),
          mimeType: input.photoMimeType,
          category: input.category,
          ...(input.visualCalibration ? { visualCalibration: input.visualCalibration } : {}),
        }),
      });

      if (!res.ok) {
        return null;
      }

      const payload = (await res.json()) as VisionCalibrateResponseDto;
      if (!payload.garmentAlphaPngBase64) {
        return null;
      }

      const hairAlphaPng = decodeOptionalPng(payload.hairAlphaPngBase64);
      const decontaminatedHairFgPng = decodeOptionalPng(payload.decontaminatedHairFgPngBase64);
      const normalMapPng = decodeOptionalPng(payload.normalMapPngBase64);
      const diffuseShadingPng = decodeOptionalPng(payload.diffuseShadingPngBase64);

      return {
        garmentAlphaPng: Buffer.from(payload.garmentAlphaPngBase64, 'base64'),
        ...(hairAlphaPng !== undefined ? { hairAlphaPng } : {}),
        ...(decontaminatedHairFgPng !== undefined ? { decontaminatedHairFgPng } : {}),
        ...(normalMapPng !== undefined ? { normalMapPng } : {}),
        ...(diffuseShadingPng !== undefined ? { diffuseShadingPng } : {}),
        isFlatLay: payload.isFlatLay ?? false,
        sourceMedianL: typeof payload.sourceMedianL === 'number' ? payload.sourceMedianL : 50,
      };
    } catch {
      // Degrade gracefully when the optional vision worker is unreachable
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
