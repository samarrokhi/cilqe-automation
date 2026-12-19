import type { BlankCategory, GuidedOutputQuality, TextilePattern } from '@cilqe/generated-types';
import type { ProviderMode } from '@cilqe/observability';
import type {
  GarmentRelightPort,
  RelightGarmentBlankInput,
  RelightGarmentBlankResult,
} from '../../../domain/ports/garment-relight.port.js';

export interface OpenRouterRelightAdapterOptions {
  readonly mode: ProviderMode;
  readonly apiKey?: string;
  readonly defaultModel?: string;
  readonly heroModel?: string;
  readonly baseUrl?: string;
  readonly fetchFn?: typeof fetch;
}

const DEFAULT_BASE_URL = 'https://openrouter.ai';
const DEFAULT_STANDARD_MODEL = 'google/gemini-3.1-flash-image';
const DEFAULT_HERO_MODEL = 'google/gemini-3.1-flash-image';

function readPngDimensions(bytes: Uint8Array): { widthPx: number; heightPx: number } {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offsets 16..23
  if (
    bytes.byteLength >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      widthPx: view.getUint32(16, false),
      heightPx: view.getUint32(20, false),
    };
  }
  return { widthPx: 0, heightPx: 0 };
}

function detectMimeType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' {
  if (bytes.byteLength >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return 'image/webp';
}

function describeCategory(category: BlankCategory): string {
  switch (category) {
    case 't-shirt':
      return 'crew-neck t-shirt';
    case 'hoodie':
      return 'pullover hoodie';
    case 'mug':
      return 'ceramic mug';
    case 'tote':
      return 'canvas tote bag';
    case 'poster':
      return 'framed poster print';
    case 'phone-case':
      return 'phone case';
    case 'pillow':
      return 'throw pillow';
    case 'uncategorized':
    default:
      return 'product';
  }
}

function describeFinish(pattern?: TextilePattern): string {
  switch (pattern) {
    case 'HEATHER':
      return 'natural heather marled combed cotton jersey with subtle tonal knit flecks';
    case 'GARMENT_DYED':
      return 'garment-dyed ringspun cotton jersey with soft mineral-washed seam highlights';
    case 'PATTERNED':
      return 'natural combed cotton textile matching the target colorway';
    default:
      return 'natural 100% combed cotton jersey with crisp micro-weave grain and ribbed collar seams';
  }
}

export function buildRelightBlankPrompt(input: RelightGarmentBlankInput): string {
  if (input.promptOverride?.trim()) {
    return input.promptOverride.trim();
  }
  if (input.customPrompt?.trim().startsWith('Lifestyle scene:')) {
    return input.customPrompt.trim();
  }
  const targetColor =
    input.colorName && input.colorHex
      ? `${input.colorName} (sRGB ${input.colorHex})`
      : (input.colorHex ?? input.colorName ?? 'neutral medium-light grey (sRGB #D4D4D4)');
  const garmentLabel = describeCategory(input.category);
  const finishDesc = describeFinish(input.textilePattern);

  const lines = [
    `Edit ONLY the blank ${garmentLabel} in this reference photograph so its fabric becomes ${targetColor}, crafted from ${finishDesc}.`,
    'Preserve realistic fabric drape folds, stitched hems, neckline ribbing, and directional studio lighting matching the original scene.',
    'Do NOT add any printed graphics, logos, watermarks, or text onto the blank garment.',
    "Preserve the person's exact face, curly hair strands (including individual curls overlapping the shoulders and collar), skin tone, midriff, arms, hands, pants or shorts, body proportions, camera framing, and studio background cleanly without altering anything outside the garment.",
  ];
  if (input.customPrompt?.trim()) {
    lines.push(`Additional aesthetic direction: ${input.customPrompt.trim()}`);
  }
  return lines.join(' ');
}

interface OpenRouterImageResponse {
  readonly data?: readonly {
    readonly b64_json?: string;
    readonly url?: string;
  }[];
  readonly choices?: readonly {
    readonly message?: {
      readonly images?: readonly {
        readonly image_url?: { readonly url?: string };
        readonly url?: string;
      }[];
    };
  }[];
  readonly usage?: {
    readonly cost?: number;
  };
}

export class OpenRouterRelightAdapter implements GarmentRelightPort {
  private readonly mode: ProviderMode;
  private readonly apiKey: string;
  private readonly defaultModel: string;
  private readonly heroModel: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  public constructor(options: OpenRouterRelightAdapterOptions) {
    this.mode = options.mode;
    this.apiKey = (options.apiKey ?? process.env.OPENROUTER_API_KEY ?? '').trim();
    this.defaultModel =
      (options.defaultModel ?? process.env.OPENROUTER_IMAGE_MODEL ?? '').trim() ||
      DEFAULT_STANDARD_MODEL;
    this.heroModel =
      (options.heroModel ?? process.env.OPENROUTER_HERO_IMAGE_MODEL ?? '').trim() ||
      DEFAULT_HERO_MODEL;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private pickModel(quality?: GuidedOutputQuality): string {
    return quality === 'HERO_PRO' ? this.heroModel : this.defaultModel;
  }

  private async extractImageBytes(payload: OpenRouterImageResponse): Promise<Uint8Array> {
    const b64 = payload.data?.[0]?.b64_json;
    if (b64) {
      return Buffer.from(b64, 'base64');
    }

    const remoteOrDataUrl =
      payload.data?.[0]?.url ??
      payload.choices?.[0]?.message?.images?.[0]?.image_url?.url ??
      payload.choices?.[0]?.message?.images?.[0]?.url;

    if (!remoteOrDataUrl) {
      throw new Error('OpenRouter image response did not contain image bytes or URL.');
    }

    if (remoteOrDataUrl.startsWith('data:')) {
      const commaIdx = remoteOrDataUrl.indexOf(',');
      if (commaIdx === -1) {
        throw new Error('OpenRouter returned a malformed data URL.');
      }
      return Buffer.from(remoteOrDataUrl.slice(commaIdx + 1), 'base64');
    }

    const dlRes = await this.fetchFn(remoteOrDataUrl);
    if (!dlRes.ok) {
      throw new Error(`Failed to download OpenRouter image artifact (${dlRes.status}).`);
    }
    return new Uint8Array(await dlRes.arrayBuffer());
  }

  public async relightGarmentBlank(
    input: RelightGarmentBlankInput,
  ): Promise<RelightGarmentBlankResult> {
    if (this.mode === 'mock') {
      throw new Error(
        'OpenRouterRelightAdapter cannot make outbound requests in CREATIVE_PROVIDER_MODE=mock.',
      );
    }
    if (!this.apiKey) {
      throw new Error('OPENROUTER_API_KEY is required for OpenRouter garment relighting.');
    }

    const model = this.pickModel(input.outputQuality);
    const prompt = buildRelightBlankPrompt(input);
    const toDataUrl = (bytes: Uint8Array, mime: 'image/png' | 'image/jpeg' | 'image/webp'): string =>
      `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

    const inputReferences = [
      { type: 'image_url' as const, image_url: { url: toDataUrl(input.photoBytes, input.photoMimeType) } },
      ...(input.additionalReferences ?? []).map((ref) => ({
        type: 'image_url' as const,
        image_url: { url: toDataUrl(ref.bytes, ref.mimeType) },
      })),
    ];

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://cilqe.local',
      'X-Title': 'Cilqe Creative Studio',
    };

    const imagesRes = await this.fetchFn(`${this.baseUrl}/api/v1/images`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        prompt,
        aspect_ratio: input.aspectRatio,
        output_format: 'png',
        input_references: inputReferences,
      }),
    });

    let json: OpenRouterImageResponse;
    if (imagesRes.ok) {
      json = (await imagesRes.json()) as OpenRouterImageResponse;
    } else if (imagesRes.status >= 400 && imagesRes.status < 500) {
      // Fallback to /api/v1/chat/completions for chat-only multimodal models
      const chatRes = await this.fetchFn(`${this.baseUrl}/api/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          modalities: ['image', 'text'],
          image_config: { aspect_ratio: input.aspectRatio },
          messages: [
            {
              role: 'user',
              content: [
                ...inputReferences,
                { type: 'text', text: prompt },
              ],
            },
          ],
        }),
      });
      if (!chatRes.ok) {
        const errBody = await chatRes.text();
        throw new Error(
          `OpenRouter image request failed (${chatRes.status}): ${errBody.slice(0, 240)}`,
        );
      }
      json = (await chatRes.json()) as OpenRouterImageResponse;
    } else {
      const errBody = await imagesRes.text();
      throw new Error(
        `OpenRouter /api/v1/images failed (${imagesRes.status}): ${errBody.slice(0, 240)}`,
      );
    }

    const bytes = await this.extractImageBytes(json);
    const dims = readPngDimensions(bytes);
    const costUsd = typeof json.usage?.cost === 'number' ? json.usage.cost : undefined;

    return {
      bytes,
      mimeType: detectMimeType(bytes),
      widthPx: dims.widthPx,
      heightPx: dims.heightPx,
      modelUsed: model,
      ...(costUsd !== undefined ? { costUsd } : {}),
    };
  }
}
