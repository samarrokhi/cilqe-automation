import type {
  BlankCategory,
  CreateBlankTemplateProps,
} from '../../../domain/entities/blank-template.js';

export interface GelatoExternalProductDto {
  readonly productUid: string;
  readonly displayName: string;
  readonly productCategory: string;
  readonly unitCost: {
    readonly amountCents: number;
    readonly currencyCode: string;
  };
  readonly surfaces: ReadonlyArray<{
    readonly surfaceKey: string;
    readonly widthMm: number;
    readonly heightMm: number;
    readonly recommendedDpi: number;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly bleedPx: number;
    readonly safeZonePx: number;
  }>;
}

const MM_PER_INCH = 25.4;

function mapCategory(raw: string): BlankCategory {
  switch (raw.toLowerCase()) {
    case 'mug':
    case 't-shirt':
    case 'hoodie':
    case 'poster':
    case 'tote':
      return raw.toLowerCase() as BlankCategory;
    default:
      throw new Error(`Unsupported Gelato productCategory: ${raw}`);
  }
}

export function mapGelatoProductToBlankTemplateInput(
  dto: GelatoExternalProductDto,
): CreateBlankTemplateProps {
  return {
    name: dto.displayName,
    category: mapCategory(dto.productCategory),
    gelatoProductUid: dto.productUid,
    baseCostCents: dto.unitCost.amountCents,
    currency: dto.unitCost.currencyCode,
    printAreas: dto.surfaces.map((surface) => ({
      name: surface.surfaceKey,
      widthInches: Number((surface.widthMm / MM_PER_INCH).toFixed(2)),
      heightInches: Number((surface.heightMm / MM_PER_INCH).toFixed(2)),
      minDpi: surface.recommendedDpi,
      xOffsetPx: surface.offsetX,
      yOffsetPx: surface.offsetY,
      bleedMarginPx: surface.bleedPx,
      safeMarginPx: surface.safeZonePx,
    })),
  };
}
