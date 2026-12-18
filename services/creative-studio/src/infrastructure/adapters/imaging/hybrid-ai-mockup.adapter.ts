import { createHash } from 'node:crypto';
import type { ProviderMode } from '@cilqe/observability';
import sharp from 'sharp';
import type {
  AiMockupGeneratorPort,
  GenerateAiLifestyleInput,
  GenerateGuidedMockupInput,
  SynthesizePatternedBlankPortInput,
} from '../../../domain/ports/ai-mockup-generator.port.js';
import type {
  GarmentCalibrationLayers,
  GarmentCalibrationVisionPort,
} from '../../../domain/ports/garment-calibration-vision.port.js';
import type { GarmentRelightPort } from '../../../domain/ports/garment-relight.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';
import { GeminiMockupAdapter } from '../gemini/gemini-mockup.adapter.js';
import { OpenRouterRelightAdapter } from '../openrouter/openrouter-relight.adapter.js';
import { HttpVisionCalibrationAdapter } from '../vision/http-vision-calibration.adapter.js';
import {
  compositeGuidedDtgMockup,
  pickNearestAspectRatio,
} from './guided-dtg-compositor.js';
import { RENDER_TARGET_SIZE_PX } from './textile-recolor.js';

export interface HybridAiMockupAdapterOptions {
  readonly mode: ProviderMode;
  readonly relightPort: GarmentRelightPort;
  readonly visionPort: GarmentCalibrationVisionPort;
  readonly fallbackGenerator: AiMockupGeneratorPort;
  readonly maxCacheEntries?: number;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function setBounded<T>(cache: Map<string, T>, key: string, value: T, maxEntries: number): void {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, value);
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export class HybridAiMockupAdapter implements AiMockupGeneratorPort {
  private readonly mode: ProviderMode;
  private readonly relightPort: GarmentRelightPort;
  private readonly visionPort: GarmentCalibrationVisionPort;
  private readonly fallbackGenerator: AiMockupGeneratorPort;
  private readonly maxCacheEntries: number;
  private readonly calibrationCache = new Map<string, GarmentCalibrationLayers | null>();
  private readonly relightCache = new Map<string, Uint8Array>();

  public constructor(options: HybridAiMockupAdapterOptions) {
    this.mode = options.mode;
    this.relightPort = options.relightPort;
    this.visionPort = options.visionPort;
    this.fallbackGenerator = options.fallbackGenerator;
    this.maxCacheEntries = options.maxCacheEntries ?? 24;
  }

  public async generateLifestyleScene(input: GenerateAiLifestyleInput): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      return this.fallbackGenerator.generateLifestyleScene(input);
    }

    const rotMeta = await sharp(Buffer.from(input.studioCompositeBytes)).rotate().metadata();
    const rawW = rotMeta.width ?? RENDER_TARGET_SIZE_PX;
    const rawH = rotMeta.height ?? RENDER_TARGET_SIZE_PX;
    const aspectRatio = pickNearestAspectRatio(rawW, rawH);

    const relit = await this.relightPort.relightGarmentBlank({
      photoBytes: input.studioCompositeBytes,
      photoMimeType: 'image/webp',
      category: input.category,
      colorHex: input.colorHex,
      ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
      ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
      aspectRatio,
      ...(input.outputQuality !== undefined ? { outputQuality: input.outputQuality } : {}),
      customPrompt: `Lifestyle scene: Place the exact printed product and artwork from the reference image into a photorealistic "${input.scenePreset}" editorial environment for view "${input.view}" (${input.colorName ?? input.colorHex}), keeping the printed artwork sharp, undistorted, and color-accurate.`,
    });

    const fitScale = RENDER_TARGET_SIZE_PX / Math.max(rawW, rawH);
    const outW = Math.max(16, Math.round(rawW * fitScale));
    const outH = Math.max(16, Math.round(rawH * fitScale));
    const webpBytes = await sharp(Buffer.from(relit.bytes))
      .rotate()
      .toColorspace('srgb')
      .resize(outW, outH, { kernel: 'lanczos3' })
      .webp({ quality: 95, smartSubsample: true })
      .toBuffer();

    const contentHash = createHash('sha256').update(webpBytes).digest('hex');
    return {
      bytes: webpBytes,
      contentHash,
      widthPx: outW,
      heightPx: outH,
      mimeType: 'image/webp',
    };
  }

  public async generateGuidedMockup(input: GenerateGuidedMockupInput): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      return this.fallbackGenerator.generateGuidedMockup(input);
    }

    const primaryPhoto = input.referencePhotos[0];
    if (!primaryPhoto) {
      throw new Error('At least one reference photo is required for guided mockup generation.');
    }

    const photoHash = sha256Hex(primaryPhoto.bytes);
    const rotMeta = await sharp(Buffer.from(primaryPhoto.bytes)).rotate().metadata();
    const aspectRatio = pickNearestAspectRatio(rotMeta.width ?? 1, rotMeta.height ?? 1);

    let calibrationLayers = this.calibrationCache.get(photoHash);
    if (calibrationLayers === undefined && !this.calibrationCache.has(photoHash)) {
      calibrationLayers = await this.visionPort.calibrateGarmentPhoto({
        photoBytes: primaryPhoto.bytes,
        photoMimeType: primaryPhoto.mimeType,
        category: input.category,
        visualCalibration: input.visualCalibration ?? null,
      });
      setBounded(this.calibrationCache, photoHash, calibrationLayers, this.maxCacheEntries);
    }

    const needsRecolor = Boolean(!input.skipRecolor && input.colorHex);
    let relitBlankBytes: Uint8Array = primaryPhoto.bytes;

    if (needsRecolor) {
      const relightKey = [
        photoHash,
        input.category,
        input.colorHex ?? '',
        input.colorName ?? '',
        input.textilePattern ?? 'SOLID',
        input.outputQuality ?? 'STANDARD',
        aspectRatio,
        input.customPrompt ?? '',
      ].join('|');

      const cached = this.relightCache.get(relightKey);
      if (cached) {
        relitBlankBytes = cached;
      } else {
        const relit = await this.relightPort.relightGarmentBlank({
          photoBytes: primaryPhoto.bytes,
          photoMimeType: primaryPhoto.mimeType,
          category: input.category,
          ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
          ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
          ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
          aspectRatio,
          ...(input.outputQuality !== undefined ? { outputQuality: input.outputQuality } : {}),
          ...(input.customPrompt !== undefined ? { customPrompt: input.customPrompt } : {}),
        });
        relitBlankBytes = relit.bytes;
        setBounded(this.relightCache, relightKey, relitBlankBytes, this.maxCacheEntries);
      }
    }

    return compositeGuidedDtgMockup({
      origPhotoBytes: primaryPhoto.bytes,
      relitBlankBytes,
      artworkBytes: input.artworkBytes,
      category: input.category,
      view: input.view,
      placement: input.placement,
      ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
      ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
      ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
      ...(input.skipRecolor !== undefined ? { skipRecolor: input.skipRecolor } : {}),
      ...(input.widthInches !== undefined ? { widthInches: input.widthInches } : {}),
      ...(input.heightInches !== undefined ? { heightInches: input.heightInches } : {}),
      ...(input.visualCalibration !== undefined
        ? { visualCalibration: input.visualCalibration }
        : {}),
      ...(calibrationLayers !== undefined ? { calibrationLayers } : {}),
    });
  }

  public async synthesizePatternedBlank(
    input: SynthesizePatternedBlankPortInput,
  ): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      return this.fallbackGenerator.synthesizePatternedBlank(input);
    }

    const rotMeta = await sharp(Buffer.from(input.basePhoto.bytes)).rotate().metadata();
    const rawW = rotMeta.width ?? RENDER_TARGET_SIZE_PX;
    const rawH = rotMeta.height ?? RENDER_TARGET_SIZE_PX;
    const aspectRatio = pickNearestAspectRatio(rawW, rawH);

    const relit = await this.relightPort.relightGarmentBlank({
      photoBytes: input.basePhoto.bytes,
      photoMimeType: input.basePhoto.mimeType,
      category: input.category,
      ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
      colorName: input.colorName,
      textilePattern: input.textilePattern,
      aspectRatio,
      ...(input.outputQuality !== undefined ? { outputQuality: input.outputQuality } : {}),
      ...(input.customPrompt !== undefined ? { customPrompt: input.customPrompt } : {}),
    });

    const fitScale = RENDER_TARGET_SIZE_PX / Math.max(rawW, rawH);
    const outW = Math.max(16, Math.round(rawW * fitScale));
    const outH = Math.max(16, Math.round(rawH * fitScale));

    const webpBytes = await sharp(Buffer.from(relit.bytes))
      .rotate()
      .toColorspace('srgb')
      .resize(outW, outH, { kernel: 'lanczos3' })
      .webp({ quality: 95, smartSubsample: true })
      .toBuffer();

    const contentHash = createHash('sha256').update(webpBytes).digest('hex');
    return {
      bytes: webpBytes,
      contentHash,
      widthPx: outW,
      heightPx: outH,
      mimeType: 'image/webp',
    };
  }
}

export function createAiMockupGenerator(options: {
  readonly mode: ProviderMode;
  readonly env?: NodeJS.ProcessEnv;
}): AiMockupGeneratorPort {
  const env = options.env ?? process.env;
  const geminiFallback = new GeminiMockupAdapter({ mode: options.mode });
  const openRouterKey = (env.OPENROUTER_API_KEY ?? '').trim();
  const preferredProvider = (env.AI_MOCKUP_PROVIDER ?? '').trim().toLowerCase();

  if (options.mode === 'mock' || !openRouterKey || preferredProvider === 'gemini') {
    return geminiFallback;
  }

  return new HybridAiMockupAdapter({
    mode: options.mode,
    relightPort: new OpenRouterRelightAdapter({
      mode: options.mode,
      apiKey: openRouterKey,
      ...(env.OPENROUTER_IMAGE_MODEL ? { defaultModel: env.OPENROUTER_IMAGE_MODEL } : {}),
      ...(env.OPENROUTER_HERO_IMAGE_MODEL ? { heroModel: env.OPENROUTER_HERO_IMAGE_MODEL } : {}),
    }),
    visionPort: new HttpVisionCalibrationAdapter({
      mode: options.mode,
      ...(env.VISION_WORKER_URL ? { workerUrl: env.VISION_WORKER_URL } : {}),
      ...(env.VISION_WORKER_TOKEN ? { apiToken: env.VISION_WORKER_TOKEN } : {}),
    }),
    fallbackGenerator: geminiFallback,
  });
}
