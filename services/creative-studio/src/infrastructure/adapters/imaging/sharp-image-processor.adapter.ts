import { createHash } from 'node:crypto';
import { DomainError } from '@cilqe/domain-primitives';
import sharp from 'sharp';
import { MIN_REFERENCE_PHOTO_DIMENSION_PX } from '../../../domain/entities/product-reference-photo.js';
import type {
  ImageProcessorPort,
  InspectedImageResult,
  InspectedReferencePhotoResult,
} from '../../../domain/ports/image-processor.port.js';

function resolveMimeType(
  format: string | undefined,
  declaredMimeType?: string,
): 'image/png' | 'image/jpeg' | 'image/webp' {
  switch (format) {
    case 'png':
      return 'image/png';
    case 'jpeg':
    case 'jpg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    default: {
      if (declaredMimeType === 'image/png') return 'image/png';
      if (declaredMimeType === 'image/jpeg') return 'image/jpeg';
      if (declaredMimeType === 'image/webp') return 'image/webp';
      throw new Error(`Unsupported image format: ${format ?? 'unknown'}`);
    }
  }
}

export class SharpImageProcessorAdapter implements ImageProcessorPort {
  public async inspectAndNormalize(
    bytes: Uint8Array,
    declaredMimeType?: string,
  ): Promise<InspectedImageResult> {
    const inputBuffer = Buffer.from(bytes);
    const meta = await sharp(inputBuffer, { failOn: 'error' }).metadata();
    const widthPx = meta.width ?? 0;
    const heightPx = meta.height ?? 0;
    if (widthPx <= 0 || heightPx <= 0) {
      throw new Error('Image dimensions could not be determined.');
    }

    const mimeType = resolveMimeType(meta.format, declaredMimeType);
    const hasAlpha = Boolean(meta.hasAlpha);

    // Normalize non-sRGB color spaces (e.g. CMYK) to sRGB while keeping original encoding format
    let pipeline = sharp(inputBuffer).toColorspace('srgb');
    if (mimeType === 'image/png') {
      pipeline = pipeline.png();
    } else if (mimeType === 'image/jpeg') {
      pipeline = pipeline.jpeg({ quality: 95, chromaSubsampling: '4:4:4' });
    } else {
      pipeline = pipeline.webp({ quality: 95, smartSubsample: true });
    }
    const normalizedBytes = await pipeline.toBuffer();

    const sample = await sharp(normalizedBytes)
      .ensureAlpha()
      .resize(128, 128, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const sampleW = sample.info.width;
    const sampleH = sample.info.height;
    const totalPixels = sampleW * sampleH;

    let opaqueBackgroundWarning = !hasAlpha;
    if (hasAlpha) {
      let opaqueCount = 0;
      for (let i = 3; i < sample.data.length; i += 4) {
        if (sample.data[i] === 255) opaqueCount++;
      }
      if (totalPixels > 0 && opaqueCount / totalPixels > 0.95) {
        opaqueBackgroundWarning = true;
      }
    }

    const borderPx = Math.max(2, Math.round(Math.min(sampleW, sampleH) * 0.02));
    let perimeterTotal = 0;
    let opaquePerimeter = 0;
    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        if (x < borderPx || x >= sampleW - borderPx || y < borderPx || y >= sampleH - borderPx) {
          perimeterTotal++;
          const alpha = sample.data[(y * sampleW + x) * 4 + 3] ?? 0;
          if (alpha > 200) opaquePerimeter++;
        }
      }
    }
    const hardBorderNearEdgeWarning =
      perimeterTotal > 0 && opaquePerimeter / perimeterTotal > 0.7;

    const thumbnailWebpBytes = await sharp(normalizedBytes)
      .resize(400, 400, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 82 })
      .toBuffer();

    const contentHash = createHash('sha256').update(normalizedBytes).digest('hex');

    return {
      widthPx,
      heightPx,
      hasAlpha,
      opaqueBackgroundWarning,
      hardBorderNearEdgeWarning,
      colorSpace: 'srgb',
      mimeType,
      contentHash,
      normalizedBytes,
      thumbnailWebpBytes,
    };
  }

  public async inspectReferencePhoto(
    bytes: Uint8Array,
    declaredMimeType?: string,
  ): Promise<InspectedReferencePhotoResult> {
    const inputBuffer = Buffer.from(bytes);
    let meta;
    try {
      meta = await sharp(inputBuffer, { failOn: 'error' }).metadata();
    } catch (cause) {
      throw new DomainError(
        'INVALID_IMAGE_FILE',
        cause instanceof Error ? cause.message : 'Unable to decode product reference photo.',
      );
    }

    let mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    try {
      mimeType = resolveMimeType(meta.format, declaredMimeType);
    } catch {
      throw new DomainError(
        'UNSUPPORTED_IMAGE_MIME',
        'Product reference photos must be PNG, JPEG, or WebP images.',
      );
    }

    // Apply EXIF rotation and normalize to sRGB up to 2048px on any background
    let pipeline = sharp(inputBuffer)
      .rotate()
      .toColorspace('srgb')
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true });

    if (mimeType === 'image/png') {
      pipeline = pipeline.png();
    } else if (mimeType === 'image/jpeg') {
      pipeline = pipeline.jpeg({ quality: 95, chromaSubsampling: '4:4:4' });
    } else {
      pipeline = pipeline.webp({ quality: 95, smartSubsample: true });
    }

    const { data: normalizedBytes, info } = await pipeline.toBuffer({ resolveWithObject: true });
    const widthPx = info.width;
    const heightPx = info.height;
    if (
      widthPx < MIN_REFERENCE_PHOTO_DIMENSION_PX ||
      heightPx < MIN_REFERENCE_PHOTO_DIMENSION_PX
    ) {
      throw new DomainError(
        'INVALID_IMAGE_DIMENSIONS',
        `Product reference photo (${widthPx}x${heightPx}px) must be at least ${MIN_REFERENCE_PHOTO_DIMENSION_PX}x${MIN_REFERENCE_PHOTO_DIMENSION_PX}px.`,
      );
    }

    const contentHash = createHash('sha256').update(normalizedBytes).digest('hex');

    return {
      widthPx,
      heightPx,
      mimeType,
      contentHash,
      normalizedBytes: new Uint8Array(normalizedBytes),
    };
  }
}
