import { createHash } from 'node:crypto';
import type { MockupScenePreset } from '@cilqe/generated-types';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import { GoogleGenAI } from '@google/genai';
import sharp from 'sharp';
import type {
  AiMockupGeneratorPort,
  GenerateAiLifestyleInput,
} from '../../../domain/ports/ai-mockup-generator.port.js';
import type { RenderedImageResult } from '../../../domain/ports/mockup-compositor.port.js';

const SCENE_PROMPTS: Record<MockupScenePreset, string> = {
  'minimal-studio-model':
    'Editorial minimal Scandinavian studio product photography. Keep the printed artwork and product silhouette completely faithful to the reference image, soft natural daylight, neutral concrete backdrop.',
  'cafe-tabletop':
    'Warm artisan cafe tabletop lifestyle photograph with natural morning sunlight, soft depth of field, wooden counter, keeping the printed product and artwork sharp and unmodified.',
  'gallery-wall-frame':
    'Contemporary minimalist living room interior with soft gallery lighting, linen sofa below, keeping the product artwork crisp, undistorted, and color-accurate.',
  'urban-streetwear':
    'Clean architectural outdoor lifestyle photography in soft overcast daylight, concrete steps and warm stone textures, keeping the apparel color and printed artwork exact.',
};

const MOCK_BG_THEMES: Record<MockupScenePreset, { top: string; bottom: string; label: string }> = {
  'minimal-studio-model': { top: '#e2e8f0', bottom: '#94a3b8', label: 'MINIMAL STUDIO' },
  'cafe-tabletop': { top: '#f5e6d3', bottom: '#c29b70', label: 'CAFE TABLETOP' },
  'gallery-wall-frame': { top: '#ede9fe', bottom: '#c4b5fd', label: 'GALLERY WALL' },
  'urban-streetwear': { top: '#cbd5e1', bottom: '#475569', label: 'URBAN STREETWEAR' },
};

export interface GeminiMockupAdapterConfig {
  readonly mode?: ProviderMode;
  readonly apiKey?: string;
}

export class GeminiMockupAdapter implements AiMockupGeneratorPort {
  private readonly mode: ProviderMode;
  private readonly apiKey: string | undefined;

  public constructor(config: GeminiMockupAdapterConfig = {}) {
    this.mode = config.mode ?? resolveProviderConfig().mode;
    this.apiKey = config.apiKey ?? process.env.GEMINI_API_KEY;
  }

  public async generateLifestyleScene(
    input: GenerateAiLifestyleInput,
  ): Promise<RenderedImageResult> {
    if (this.mode === 'mock') {
      return this.generateMockScene(input);
    }

    if (!this.apiKey) {
      throw new Error(
        `GEMINI_API_KEY is required when PROVIDER_MODE=${this.mode} for AI lifestyle mockups.`,
      );
    }

    const ai = new GoogleGenAI({ apiKey: this.apiKey });
    const prompt = [
      SCENE_PROMPTS[input.scenePreset],
      `Product category: ${input.category}, color: ${input.colorHex}, view: ${input.view}.`,
      'Preserve the exact artwork design, colors, and typography on the product.',
    ].join(' ');

    const base64Composite = Buffer.from(input.studioCompositeBytes).toString('base64');

    const interaction = await ai.interactions.create({
      model: 'gemini-nano-banana-2.1',
      response_modalities: ['image'],
      input: [
        { type: 'text', text: prompt },
        { type: 'image', data: base64Composite, mime_type: 'image/webp' },
      ],
    });

    const imageData = interaction.output_image?.data;
    if (!imageData) {
      throw new Error(
        `Gemini interaction ${interaction.id ?? 'unknown'} did not return an output_image.`,
      );
    }

    const rawBytes = Buffer.from(imageData, 'base64');
    const normalizedWebp = await sharp(rawBytes)
      .resize(1200, 1200, { fit: 'cover' })
      .webp({ quality: 88 })
      .toBuffer();

    const contentHash = createHash('sha256').update(normalizedWebp).digest('hex');

    return {
      bytes: normalizedWebp,
      contentHash,
      widthPx: 1200,
      heightPx: 1200,
      mimeType: 'image/webp',
    };
  }

  private async generateMockScene(
    input: GenerateAiLifestyleInput,
  ): Promise<RenderedImageResult> {
    const theme = MOCK_BG_THEMES[input.scenePreset];
    const backdropSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${theme.top}"/>
          <stop offset="100%" stop-color="${theme.bottom}"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="1200" fill="url(#bg)"/>
      <rect x="80" y="80" width="1040" height="1040" rx="32" fill="#ffffff" fill-opacity="0.35"/>
      <text x="600" y="1145" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="700" fill="#0f172a" fill-opacity="0.7">${theme.label} · ${input.colorHex}</text>
    </svg>`;

    const foreground = await sharp(Buffer.from(input.studioCompositeBytes))
      .resize(920, 920, { fit: 'contain' })
      .png()
      .toBuffer();

    const bytes = await sharp(Buffer.from(backdropSvg))
      .composite([{ input: foreground, left: 140, top: 110 }])
      .webp({ quality: 86 })
      .toBuffer();

    const contentHash = createHash('sha256').update(bytes).digest('hex');

    return {
      bytes,
      contentHash,
      widthPx: 1200,
      heightPx: 1200,
      mimeType: 'image/webp',
    };
  }
}
