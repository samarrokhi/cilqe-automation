import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type {
  ImageProcessorPort,
  InspectedImageResult,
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
      pipeline = pipeline.jpeg({ quality: 92 });
    } else {
      pipeline = pipeline.webp({ quality: 92 });
    }
    const normalizedBytes = await pipeline.toBuffer();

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
      colorSpace: 'srgb',
      mimeType,
      contentHash,
      normalizedBytes,
      thumbnailWebpBytes,
    };
  }
}
