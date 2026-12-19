import { createHash } from 'node:crypto';
import { getAnatomicalPlacementGuidance } from '@cilqe/domain-primitives';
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
import type {
  GarmentRelightPort,
  RelightReferenceImage,
} from '../../../domain/ports/garment-relight.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';
import { GeminiMockupAdapter } from '../gemini/gemini-mockup.adapter.js';
import { OpenRouterRelightAdapter } from '../openrouter/openrouter-relight.adapter.js';
import { HttpVisionCalibrationAdapter } from '../vision/http-vision-calibration.adapter.js';
import {
  compositeGuidedDtgMockup,
  pickNearestAspectRatio,
} from './guided-dtg-compositor.js';
import { RENDER_TARGET_SIZE_PX } from './textile-recolor.js';

export type ArtworkPlacementMode = 'openrouter' | 'deterministic';

export interface HybridAiMockupAdapterOptions {
  readonly mode: ProviderMode;
  readonly relightPort: GarmentRelightPort;
  readonly visionPort: GarmentCalibrationVisionPort;
  readonly fallbackGenerator: AiMockupGeneratorPort;
  readonly artworkPlacementMode?: ArtworkPlacementMode;
  readonly maxCacheEntries?: number;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function inspectArtworkTransparency(artworkBytes: Uint8Array): Promise<boolean> {
  const img = sharp(Buffer.from(artworkBytes));
  const meta = await img.metadata();
  if (!meta.hasAlpha || (meta.channels ?? 3) < 4) {
    return false;
  }
  const alphaRaw = await img
    .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
    .extractChannel(3)
    .raw()
    .toBuffer();
  let transparentCount = 0;
  for (let i = 0; i < alphaRaw.length; i++) {
    if (alphaRaw[i]! < 245) transparentCount++;
  }
  return alphaRaw.length > 0 && transparentCount / alphaRaw.length >= 0.02;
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
  private readonly artworkPlacementMode: ArtworkPlacementMode;
  private readonly maxCacheEntries: number;
  private readonly calibrationCache = new Map<string, GarmentCalibrationLayers | null>();
  private readonly relightCache = new Map<string, Uint8Array>();

  public constructor(options: HybridAiMockupAdapterOptions) {
    this.mode = options.mode;
    this.relightPort = options.relightPort;
    this.visionPort = options.visionPort;
    this.fallbackGenerator = options.fallbackGenerator;
    this.artworkPlacementMode = options.artworkPlacementMode ?? 'openrouter';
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
    const rawW = rotMeta.width ?? RENDER_TARGET_SIZE_PX;
    const rawH = rotMeta.height ?? RENDER_TARGET_SIZE_PX;
    const aspectRatio = pickNearestAspectRatio(rawW, rawH);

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

    if (this.artworkPlacementMode === 'openrouter') {
      return this.generateGuidedMockupWithOpenRouter({
        input,
        primaryPhotoBytes: primaryPhoto.bytes,
        primaryPhotoMime: primaryPhoto.mimeType,
        photoHash,
        rawW,
        rawH,
        aspectRatio,
        ...(calibrationLayers !== undefined ? { calibrationLayers } : {}),
      });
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
        input.outputQuality ?? 'STANDARD_2K',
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

  private async generateGuidedMockupWithOpenRouter(params: {
    readonly input: GenerateGuidedMockupInput;
    readonly primaryPhotoBytes: Uint8Array;
    readonly primaryPhotoMime: 'image/png' | 'image/jpeg' | 'image/webp';
    readonly photoHash: string;
    readonly rawW: number;
    readonly rawH: number;
    readonly aspectRatio: ReturnType<typeof pickNearestAspectRatio>;
    readonly calibrationLayers?: GarmentCalibrationLayers | null;
  }): Promise<RenderedImageResult> {
    const {
      input,
      primaryPhotoBytes,
      primaryPhotoMime,
      photoHash,
      rawW,
      rawH,
      aspectRatio,
      calibrationLayers,
    } = params;

    const additionalReferences: RelightReferenceImage[] = [];
    const guideHashes: string[] = [];

    if (input.referencePhotos[1]) {
      const alt = input.referencePhotos[1];
      additionalReferences.push({
        bytes: alt.bytes,
        mimeType: alt.mimeType,
        label: `Alternate product reference photo (${alt.view})`,
      });
    }

    let hasSyntheticGuide = false;
    const maxGuides = Math.min(2, input.printGuides.length);
    for (let i = 0; i < maxGuides; i++) {
      const guide = input.printGuides[i]!;
      if (guide.previewPngBytes && guide.previewPngBytes.byteLength > 0) {
        additionalReferences.push({
          bytes: guide.previewPngBytes,
          mimeType: 'image/png',
          label: guide.isSynthetic
            ? 'Synthetic visual calibration overlay guide'
            : `Print guide (${guide.filename})`,
        });
        guideHashes.push(sha256Hex(guide.previewPngBytes));
        if (guide.isSynthetic) hasSyntheticGuide = true;
      } else if (
        guide.mimeType === 'image/png' ||
        guide.mimeType === 'image/jpeg' ||
        guide.mimeType === 'image/webp'
      ) {
        additionalReferences.push({
          bytes: guide.bytes,
          mimeType: guide.mimeType,
          label: `Print guide (${guide.filename})`,
        });
        guideHashes.push(sha256Hex(guide.bytes));
      }
    }

    let swatchHash = '';
    if (input.patternSwatch) {
      additionalReferences.push({
        bytes: input.patternSwatch.bytes,
        mimeType: input.patternSwatch.mimeType,
        label: `Fabric swatch (${input.patternSwatch.label})`,
      });
      swatchHash = sha256Hex(input.patternSwatch.bytes);
    }

    additionalReferences.push({
      bytes: input.artworkBytes,
      mimeType: input.artworkMimeType,
      label: 'Artwork to print onto the garment',
    });

    const refDescriptions = [
      `Image 1: Reference product photograph (${input.category}, ${input.view}).`,
      ...additionalReferences.map((ref, idx) => `Image ${idx + 2}: ${ref.label}.`),
    ];

    const recolorInstruction =
      !input.skipRecolor && (input.colorHex || input.colorName)
        ? `Recolor ONLY the ${input.category} garment from Image 1 to ${input.colorName && input.colorHex ? `${input.colorName} (sRGB ${input.colorHex})` : (input.colorHex ?? input.colorName)} crafted from natural 100% combed cotton jersey with authentic fabric knit grain, ribbed crewneck collar, seams, and directional studio lighting.`
        : `Keep the exact ${input.category} garment color, fabric weave, folds, and lighting from Image 1 unchanged.`;

    const reg = input.visualCalibration?.region;
    const sizeText =
      input.widthInches && input.heightInches
        ? `Physical print dimensions: ${input.widthInches} x ${input.heightInches} inches.`
        : '';
    const calText = reg
      ? `Normalized print box: left=${Math.round(reg.xNorm * 100)}%, top=${Math.round(reg.yNorm * 100)}%, width=${Math.round(reg.widthNorm * 100)}%, height=${Math.round(reg.heightNorm * 100)}%, anchor=${reg.anchorMode}.`
      : '';

    const placementInstruction = hasSyntheticGuide
      ? `Use the synthetic calibration overlay guide image to fit the Final Image (Artwork) strictly inside the cyan dashed printable rectangle (and outside any amber NO-PRINT exclusion zones). Completely REMOVE all cyan/amber dashed lines, crosshairs, hatch marks, and dimension labels from the final image.`
      : `Print placement: "${input.placement}" on view "${input.view}". ${getAnatomicalPlacementGuidance(input.category, input.placement)} ${sizeText} ${calText} ${input.placementNotes?.trim() ? `Notes: ${input.placementNotes.trim()}` : ''}`.trim();

    const artworkHasTransparency = await inspectArtworkTransparency(input.artworkBytes);
    const targetRegionLabel = hasSyntheticGuide
      ? 'the cyan dashed printable rectangle'
      : 'the target print box';
    const artworkInstruction = !artworkHasTransparency
      ? `OPAQUE RECTANGULAR PRINT REQUIREMENT: The Final Image (Artwork) is a complete opaque rectangular print including its entire solid/dark background and four straight rectangular borders. Print the ENTIRE rectangle verbatim inside ${targetRegionLabel} — DO NOT remove, knock out, fade, vignette, crop, or make transparent any part of the artwork's background (keep the full black or colored rectangular background completely intact around the subject). Do NOT redraw, alter colors or details, or enlarge the artwork beyond the exact printable box bounds; apply ONLY subtle natural cloth folds, cotton weave texture, and studio lighting shading across the whole printed rectangle.`
      : `TRANSPARENT-BACKGROUND PRINT REQUIREMENT: Print ONLY the opaque foreground graphic and text from the Final Image (Artwork) verbatim inside ${targetRegionLabel}, letting the underlying garment fabric show through transparent areas. Do NOT alter, redraw, distort, add a background rectangle, or enlarge the graphic beyond the printable box bounds; integrate subtle DTG ink texture, cloth folds, and directional studio lighting.`;

    const promptOverride = [
      'Create a commercial e-commerce product photograph by editing Image 1 with the attached reference images:',
      ...refDescriptions,
      recolorInstruction,
      placementInstruction,
      artworkInstruction,
      "Strictly preserve the model's exact face, curly hair strands (including individual curls overlapping shoulders and collar), skin tone, exposed midriff, arms, hands, shorts/pants, pose, camera framing, and clean studio background.",
      input.customPrompt?.trim() ? `Additional direction: ${input.customPrompt.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const cacheKey = [
      'openrouter-guided-v2',
      artworkHasTransparency ? 'alpha' : 'opaque',
      photoHash,
      sha256Hex(input.artworkBytes),
      guideHashes.join(','),
      swatchHash,
      input.category,
      input.view,
      input.placement,
      input.colorHex ?? '',
      input.colorName ?? '',
      input.skipRecolor ? 'skip' : 'recolor',
      input.textilePattern ?? 'SOLID',
      input.outputQuality ?? 'STANDARD_2K',
      aspectRatio,
      JSON.stringify(reg ?? null),
      input.customPrompt ?? '',
    ].join('|');

    let generatedBytes = this.relightCache.get(cacheKey);
    if (!generatedBytes) {
      const relit = await this.relightPort.relightGarmentBlank({
        photoBytes: primaryPhotoBytes,
        photoMimeType: primaryPhotoMime,
        additionalReferences,
        category: input.category,
        ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
        ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
        ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
        aspectRatio,
        ...(input.outputQuality !== undefined ? { outputQuality: input.outputQuality } : {}),
        promptOverride,
      });
      generatedBytes = relit.bytes;
      setBounded(this.relightCache, cacheKey, generatedBytes, this.maxCacheEntries);
    }

    const fitScale = RENDER_TARGET_SIZE_PX / Math.max(rawW, rawH);
    const outW = Math.max(16, Math.round(rawW * fitScale));
    const outH = Math.max(16, Math.round(rawH * fitScale));

    let webpBytes: Buffer;
    if (calibrationLayers) {
      const origRaw = await sharp(Buffer.from(primaryPhotoBytes))
        .rotate()
        .toColorspace('srgb')
        .resize(outW, outH, { kernel: 'lanczos3' })
        .removeAlpha()
        .raw()
        .toBuffer();
      const genRaw = await sharp(Buffer.from(generatedBytes))
        .rotate()
        .toColorspace('srgb')
        .resize(outW, outH, { kernel: 'lanczos3' })
        .removeAlpha()
        .raw()
        .toBuffer();
      const garmentAlpha = await sharp(Buffer.from(calibrationLayers.garmentAlphaPng))
        .resize(outW, outH, { kernel: 'lanczos3' })
        .extractChannel(0)
        .raw()
        .toBuffer();
      const hairAlpha = calibrationLayers.hairAlphaPng
        ? await sharp(Buffer.from(calibrationLayers.hairAlphaPng))
            .resize(outW, outH, { kernel: 'lanczos3' })
            .extractChannel(0)
            .raw()
            .toBuffer()
        : null;
      const hairFgRaw =
        hairAlpha && calibrationLayers.decontaminatedHairFgPng
          ? await sharp(Buffer.from(calibrationLayers.decontaminatedHairFgPng))
              .toColorspace('srgb')
              .resize(outW, outH, { kernel: 'lanczos3' })
              .removeAlpha()
              .raw()
              .toBuffer()
          : origRaw;

      const totalPixels = outW * outH;
      const merged = Buffer.alloc(totalPixels * 3);
      for (let p = 0; p < totalPixels; p++) {
        const ga = garmentAlpha[p]! / 255;
        const ri = p * 3;
        let r = Math.round(origRaw[ri]! * (1 - ga) + genRaw[ri]! * ga);
        let g = Math.round(origRaw[ri + 1]! * (1 - ga) + genRaw[ri + 1]! * ga);
        let b = Math.round(origRaw[ri + 2]! * (1 - ga) + genRaw[ri + 2]! * ga);
        if (hairAlpha) {
          const ha = hairAlpha[p]! / 255;
          if (ha > 0.002) {
            r = Math.round(r * (1 - ha) + hairFgRaw[ri]! * ha);
            g = Math.round(g * (1 - ha) + hairFgRaw[ri + 1]! * ha);
            b = Math.round(b * (1 - ha) + hairFgRaw[ri + 2]! * ha);
          }
        }
        merged[ri] = r;
        merged[ri + 1] = g;
        merged[ri + 2] = b;
      }
      webpBytes = await sharp(merged, { raw: { width: outW, height: outH, channels: 3 } })
        .webp({ quality: 95, smartSubsample: true })
        .toBuffer();
    } else {
      webpBytes = await sharp(Buffer.from(generatedBytes))
        .rotate()
        .toColorspace('srgb')
        .resize(outW, outH, { kernel: 'lanczos3' })
        .webp({ quality: 95, smartSubsample: true })
        .toBuffer();
    }

    const contentHash = createHash('sha256').update(webpBytes).digest('hex');
    return {
      bytes: webpBytes,
      contentHash,
      widthPx: outW,
      heightPx: outH,
      mimeType: 'image/webp',
    };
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
    artworkPlacementMode:
      env.OPENROUTER_ARTWORK_PLACEMENT === 'deterministic' ? 'deterministic' : 'openrouter',
    fallbackGenerator: geminiFallback,
  });
}
