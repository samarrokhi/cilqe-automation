/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export type ProviderMode = "mock" | "sandbox" | "live";

export type ProviderId = "gelato";

export type BlankCategory =
  "mug" | "t-shirt" | "hoodie" | "poster" | "tote" | "phone-case" | "pillow" | "uncategorized";

export type ReviewDecision = "APPROVE" | "REJECT" | "REQUEST_CHANGES";

export type PrintPlacement = "default" | "back" | "sleeve_left" | "sleeve_right" | "neck_outer" | "neck_inner";

export type PrintProfileSource = "DYNAMIC_VARIANT" | "CATEGORY_FALLBACK";

export interface PrintProfileDto {
  id: string;
  category: BlankCategory;
  placement: PrintPlacement;
  name: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  bleedMarginPx: number;
  safeMarginPx: number;
  requireAlpha: boolean;
  defaultFileType: PrintPlacement;
  source?: PrintProfileSource;
  derivationNote?: string;
}

export interface ResolvePrintProfileVariantDto {
  externalProductUid: string;
  title?: string;
  options?: {
    [k: string]: string;
  };
  dimensions: CatalogProductDimensionDto[];
}

export interface ResolvePrintProfilesRequest {
  targetId?: string;
  category?: BlankCategory;
  catalogUid?: string;
  familyName?: string;
  printPlacementLabel?: string | null;
  familyAttributes?: {
    [k: string]: string;
  };
  variants: ResolvePrintProfileVariantDto[];
}

export interface ResolvePrintProfilesResponseDto {
  items: PrintProfileDto[];
}

export interface ArtworkPreflightCheckDto {
  profileId: string;
  passed: boolean;
  requiredWidthPx: number;
  requiredHeightPx: number;
  reasons: string[];
}

export interface ArtworkPackageDto {
  id: string;
  title: string;
  contentHash: string;
  storageKey: string;
  thumbnailKey: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  widthPx: number;
  heightPx: number;
  hasAlpha: boolean;
  colorSpace: string;
  fileSizeBytes: number;
  compatibleProfileIds: string[];
  preflightChecks: ArtworkPreflightCheckDto[];
  uploadedBy: string;
  createdAt: string;
}

export interface PaginatedArtworkPackagesResponseDto {
  items: ArtworkPackageDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface StudioPrintZoneDto {
  xPx: number;
  yPx: number;
  widthPx: number;
  heightPx: number;
  rotationDeg: number;
}

export interface StudioBlankBaseDto {
  id: string;
  category: BlankCategory;
  view: string;
  title: string;
  printZone: StudioPrintZoneDto;
  outputSizePx: number;
}

export type MockupKind = "STUDIO_2D" | "AI_LIFESTYLE";

export type MockupScenePreset = "minimal-studio-model" | "cafe-tabletop" | "gallery-wall-frame" | "urban-streetwear";

export interface MockupAssetDto {
  id: string;
  jobId: string;
  kind: MockupKind;
  scenePreset: MockupScenePreset | null;
  colorHex: string;
  view: string;
  contentHash: string;
  storageKey: string;
  mimeType: "image/webp" | "image/png" | "image/jpeg";
  widthPx: number;
  heightPx: number;
  offerId: string | null;
  bundleItemId: string | null;
  artworkPackageId: string;
  createdAt: string;
}

export type MockupRenderJobStatus = "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";

export type MockupRenderTargetType = "OFFER" | "BUNDLE_ITEM";

export interface MockupRenderItemResultDto {
  kind: MockupKind;
  colorHex: string;
  view: string;
  scenePreset: MockupScenePreset | null;
  outcome: "CREATED" | "FAILED";
  mockupAssetId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface CreateMockupRenderJobColorDto {
  colorHex: string;
  label?: string;
}

export interface CreateMockupRenderJobRequest {
  targetType: MockupRenderTargetType;
  targetId: string;
  category: BlankCategory;
  artworkPackageId: string;
  printProfileId: string;
  placement: PrintPlacement;
  /**
   * @minItems 1
   * @maxItems 12
   */
  colors:
    | [CreateMockupRenderJobColorDto]
    | [CreateMockupRenderJobColorDto, CreateMockupRenderJobColorDto]
    | [CreateMockupRenderJobColorDto, CreateMockupRenderJobColorDto, CreateMockupRenderJobColorDto]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ]
    | [
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto,
        CreateMockupRenderJobColorDto
      ];
  /**
   * @minItems 1
   * @maxItems 4
   */
  views?: [string] | [string, string] | [string, string, string] | [string, string, string, string];
  xOffsetPx?: number;
  yOffsetPx?: number;
  scale?: number;
  /**
   * @maxItems 4
   */
  aiScenePresets?:
    | []
    | [MockupScenePreset]
    | [MockupScenePreset, MockupScenePreset]
    | [MockupScenePreset, MockupScenePreset, MockupScenePreset]
    | [MockupScenePreset, MockupScenePreset, MockupScenePreset, MockupScenePreset];
  printProfile?: PrintProfileDto;
}

export interface MockupRenderJobDto {
  jobId: string;
  workflowId: string;
  idempotencyKey: string;
  targetType: MockupRenderTargetType;
  targetId: string;
  status: MockupRenderJobStatus;
  requestedBy: string;
  items: MockupRenderItemResultDto[];
  createdAt: string;
  updatedAt: string;
}

export type CatalogVariantStatus = "ACTIVE" | "DEACTIVATED" | "DEPRECATED" | "DISCONTINUED";

export interface ProviderCatalogSummaryDto {
  catalogUid: string;
  title: string;
}

export interface ProviderCatalogAttributeValueDto {
  valueUid: string;
  title: string;
}

export interface ProviderCatalogAttributeDto {
  attributeUid: string;
  title: string;
  values: ProviderCatalogAttributeValueDto[];
}

export interface ProviderCatalogDetailDto {
  catalogUid: string;
  title: string;
  attributes: ProviderCatalogAttributeDto[];
}

export interface CatalogSearchRequest {
  attributeFilters?: {
    [k: string]: string[];
  };
  limit?: number;
  offset?: number;
}

export interface CatalogSearchPreviewItemDto {
  externalProductUid: string;
  familyKey: string;
  familyTitle: string;
  variantTitle: string;
  attributes: {
    [k: string]: string;
  };
  colorHex: string | null;
  weightGrams: number | null;
  isPrintable: boolean | null;
  productStatus: CatalogVariantStatus;
}

export interface CatalogColorOptionDto {
  name: string;
  hex: string | null;
}

export interface CatalogFamilyBasePriceDto {
  country: string;
  currency: string;
  unitCostCents: number;
}

export interface CatalogSearchFamilyPreviewDto {
  familyKey: string;
  familyTitle: string;
  catalogUid: string;
  inferredCategory: BlankCategory;
  brand: string | null;
  printPlacementLabel: string | null;
  fabricSummary: string | null;
  supplierUrl: string;
  previewImageUrl: string | null;
  familyAttributes: {
    [k: string]: string;
  };
  variantCount: number;
  isExactSummary: boolean;
  colorOptions: CatalogColorOptionDto[];
  sizeOptions: string[];
  colorSwatches: string[];
  sampleProductUids: string[];
  basePrice: CatalogFamilyBasePriceDto | null;
}

export interface HydrateCatalogFamilyItemRequest {
  familyKey: string;
  familyAttributes: {
    [k: string]: string;
  };
  sampleProductUid: string;
}

export interface HydrateCatalogFamiliesRequest {
  country: string;
  currency: string;
  /**
   * @minItems 1
   * @maxItems 25
   */
  families: [HydrateCatalogFamilyItemRequest, ...HydrateCatalogFamilyItemRequest[]];
}

export interface HydratedCatalogFamilySummaryDto {
  familyKey: string;
  variantCount: number;
  isExactSummary: boolean;
  colorOptions: CatalogColorOptionDto[];
  sizeOptions: string[];
  fabricSummary: string | null;
  basePrice: CatalogFamilyBasePriceDto | null;
}

export interface HydrateCatalogFamiliesResponseDto {
  catalogUid: string;
  country: string;
  currency: string;
  summaries: HydratedCatalogFamilySummaryDto[];
}

export interface CatalogSearchResponseDto {
  catalogUid: string;
  totalEstimated: number;
  totalFamilies: number | null;
  limit: number;
  offset: number;
  hasMore: boolean;
  families: CatalogSearchFamilyPreviewDto[];
  items: CatalogSearchPreviewItemDto[];
  attributeHits: {
    [k: string]: {
      [k: string]: number;
    };
  };
}

export interface CatalogProductDimensionDto {
  key: string;
  value: string;
  measureUnit: string;
}

export interface CatalogVariantDetailDto {
  externalProductUid: string;
  status: CatalogVariantStatus;
  title: string;
  options: {
    [k: string]: string;
  };
  colorHex: string | null;
  weightGrams: number | null;
  dimensions: CatalogProductDimensionDto[];
  isPrintable: boolean | null;
  isStockable: boolean | null;
  supportedCountries: string[];
  notSupportedCountries: string[];
}

export interface CatalogFamilyVariantsRequest {
  familyKey: string;
  familyAttributes: {
    [k: string]: string;
  };
}

export interface CatalogFamilyVariantsResponseDto {
  provider: ProviderId;
  catalogUid: string;
  familyKey: string;
  familyTitle: string;
  inferredCategory: BlankCategory;
  brand: string | null;
  printPlacementLabel: string | null;
  fabricSummary: string | null;
  supplierUrl: string;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  totalVariants: number;
  variants: CatalogVariantDetailDto[];
}

export interface CatalogVariantPriceQuoteDto {
  externalProductUid: string;
  country: string;
  currency: string;
  unitCostCents: number;
  priceFetchedAt: string;
}

export interface CatalogVariantPricesRequest {
  /**
   * @minItems 1
   * @maxItems 15
   */
  productUids:
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string, string, string]
    | [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string
      ];
  country: string;
  currency: string;
}

export interface CatalogVariantPricesResponseDto {
  provider: ProviderId;
  country: string;
  currency: string;
  quotes: CatalogVariantPriceQuoteDto[];
  missingProductUids: string[];
}

export interface OfferVariantSnapshotDto {
  externalProductUid: string;
  title: string;
  options: {
    [k: string]: string;
  };
  colorHex: string | null;
  weightGrams: number | null;
  dimensions: CatalogProductDimensionDto[];
  supportedCountries: string[];
  notSupportedCountries: string[];
  unitCostCents: number;
  currency: string;
  priceFetchedAt: string;
}

export type OfferStatus = "DRAFT" | "READY_FOR_REVIEW";

export type OfferPricingStrategy = "UNIFORM" | "PER_VARIANT";

export interface OfferPricingConfigDto {
  strategy: OfferPricingStrategy;
  uniformRetailPriceCents: number | null;
  variantRetailPrices: {
    [k: string]: number;
  };
  estimatedShippingCents: number;
  channelFeeBps: number;
  fixedChannelFeeCents: number;
  targetMinMarginBps: number;
}

export interface VariantMarginDto {
  externalProductUid: string;
  retailPriceCents: number;
  unitCostCents: number;
  estimatedShippingCents: number;
  channelFeeCents: number;
  netProfitCents: number;
  grossMarginBps: number;
  meetsFloor: boolean;
}

export interface MarginSummaryDto {
  currency: string;
  targetMinMarginBps: number;
  minMarginBps: number;
  maxMarginBps: number;
  minNetProfitCents: number;
  maxNetProfitCents: number;
  allVariantsMeetFloor: boolean;
  variants: VariantMarginDto[];
}

export interface OfferPlacementBindingDto {
  placement: PrintPlacement;
  printProfileId: string;
  artworkPackageId: string;
  artworkContentHash: string;
  xOffsetPx: number;
  yOffsetPx: number;
  scale: number;
}

export interface OfferCreativeBindingDto {
  /**
   * @minItems 1
   */
  placements: [OfferPlacementBindingDto, ...OfferPlacementBindingDto[]];
  mockupAssetIds: string[];
  primaryMockupAssetId: string | null;
}

export interface BundlePricingConfigDto {
  bundleRetailPriceCents: number;
  estimatedShippingCents: number;
  channelFeeBps: number;
  fixedChannelFeeCents: number;
  targetMinMarginBps: number;
}

export interface BundleMarginSummaryDto {
  currency: string;
  targetMinMarginBps: number;
  bundleRetailPriceCents: number;
  worstCaseUnitCostCents: number;
  estimatedShippingCents: number;
  channelFeeCents: number;
  worstCaseNetProfitCents: number;
  worstCaseGrossMarginBps: number;
  meetsFloor: boolean;
}

export interface UpdateOfferPricingRequest {
  strategy: OfferPricingStrategy;
  uniformRetailPriceCents: number | null;
  variantRetailPrices: {
    [k: string]: number;
  };
  estimatedShippingCents: number;
  channelFeeBps: number;
  fixedChannelFeeCents: number;
  targetMinMarginBps: number;
}

export interface UpdateOfferCreativeRequest {
  /**
   * @minItems 1
   */
  placements: [OfferPlacementBindingDto, ...OfferPlacementBindingDto[]];
  mockupAssetIds: string[];
  primaryMockupAssetId: string | null;
}

export interface UpdateBundlePricingRequest {
  bundleRetailPriceCents: number;
  estimatedShippingCents: number;
  channelFeeBps: number;
  fixedChannelFeeCents: number;
  targetMinMarginBps: number;
}

export interface UpdateBundleItemCreativeRequest {
  /**
   * @minItems 1
   */
  placements: [OfferPlacementBindingDto, ...OfferPlacementBindingDto[]];
  mockupAssetIds: string[];
  primaryMockupAssetId: string | null;
}

export interface TransitionOfferStatusRequest {
  status: OfferStatus;
}

export interface ProductOfferDto {
  id: string;
  title: string;
  status: OfferStatus;
  provider: ProviderId;
  catalogUid: string;
  externalFamilyKey: string;
  country: string;
  currency: string;
  familyName: string;
  brand: string | null;
  printPlacementLabel: string | null;
  fabricSummary: string | null;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
  pricing: OfferPricingConfigDto | null;
  marginSummary: MarginSummaryDto | null;
  creativeBinding: OfferCreativeBindingDto | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductOfferRequest {
  title: string;
  provider: ProviderId;
  catalogUid: string;
  externalFamilyKey: string;
  country: string;
  currency: string;
  familyName: string;
  brand?: string | null;
  printPlacementLabel?: string | null;
  fabricSummary?: string | null;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
}

export interface UpdateProductOfferRequest {
  title?: string;
  /**
   * @minItems 1
   */
  variantUids?: [string, ...string[]];
}

export interface RefreshOfferPricesRequest {
  country: string;
  currency: string;
  /**
   * @minItems 1
   */
  quotes: [CatalogVariantPriceQuoteDto, ...CatalogVariantPriceQuoteDto[]];
}

export interface PaginatedProductOffersResponseDto {
  items: ProductOfferDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface ProductBundleItemDto {
  id: string;
  bundleId: string;
  position: number;
  label: string;
  quantity: number;
  provider: ProviderId;
  catalogUid: string;
  externalFamilyKey: string;
  familyName: string;
  brand: string | null;
  printPlacementLabel: string | null;
  fabricSummary: string | null;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
  creativeBinding: OfferCreativeBindingDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductBundleDto {
  id: string;
  title: string;
  status: OfferStatus;
  country: string;
  currency: string;
  items: ProductBundleItemDto[];
  pricing: BundlePricingConfigDto | null;
  marginSummary: BundleMarginSummaryDto | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AddBundleItemRequest {
  label?: string;
  quantity?: number;
  provider: ProviderId;
  catalogUid: string;
  externalFamilyKey: string;
  country: string;
  currency: string;
  familyName: string;
  brand?: string | null;
  printPlacementLabel?: string | null;
  fabricSummary?: string | null;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
}

export interface CreateProductBundleRequest {
  title: string;
  country: string;
  currency: string;
  initialItem?: AddBundleItemRequest;
}

export interface UpdateProductBundleRequest {
  title: string;
}

export interface UpdateBundleItemRequest {
  label?: string;
  quantity?: number;
  /**
   * @minItems 1
   */
  variantUids?: [string, ...string[]];
}

export interface RefreshBundlePricesRequest {
  country: string;
  currency: string;
  /**
   * @minItems 1
   */
  quotes: [CatalogVariantPriceQuoteDto, ...CatalogVariantPriceQuoteDto[]];
}

export interface PaginatedProductBundlesResponseDto {
  items: ProductBundleDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}
