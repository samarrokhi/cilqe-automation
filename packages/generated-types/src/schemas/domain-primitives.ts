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
  unverifiedSafeMarginApplied?: boolean;
  hardBorderNearEdgeWarning?: boolean;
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
  opaqueBackgroundWarning?: boolean;
  hardBorderNearEdgeWarning?: boolean;
}

export interface PaginatedArtworkPackagesResponseDto {
  items: ArtworkPackageDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export type TextilePattern = "SOLID" | "HEATHER" | "GARMENT_DYED" | "PATTERNED" | "RIGID";

export type PatternSubtype = "CONTRAST_TRIM" | "ALLOVER_REPEAT" | "ORGANIC_DYE";

export type ReferencePhotoRole = "PRODUCT_BASE" | "COLORWAY_EXACT" | "PATTERN_SWATCH";

export type GuidedOutputQuality = "STANDARD_2K" | "HERO_PRO";

export interface ColorwayContrastSpecDto {
  bodyHex: string;
  accentHex: string;
  accentZone: "sleeves" | "collar_cuffs" | "hood_pocket" | "panels";
}

export type BlankTintMode = "NONE" | "RECOLOR" | "SVG";

export type BlankReadinessStatus = "PHOTOREAL_READY" | "PARTIAL" | "SVG_FALLBACK";

export type BlankInkProfile = "LIGHT" | "DARK" | "AUTO";

export interface BlankAssetPackKeysDto {
  baseImageKey: string;
  maskImageKey: string;
  displacementMapKey: string;
  lightingMapKey: string;
}

export interface BlankGeometryCalibrationDto {
  centerXSlope: number;
  centerXIntercept: number;
  widthSlope: number;
  widthIntercept: number;
  refWidthPx: number;
  drapeCurveFactor: number;
  wrinkleScalePx: number;
  inkProfile: BlankInkProfile;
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
  blankFamilyKey?: string | null;
  textilePattern?: TextilePattern;
  colorSlug?: string | null;
  tintMode?: BlankTintMode;
  assetPackKeys?: BlankAssetPackKeysDto | null;
  geometryCalibration?: BlankGeometryCalibrationDto | null;
  calibrationVersion?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateStudioBlankCalibrationRequest {
  title?: string;
  textilePattern?: TextilePattern;
  colorSlug?: string | null;
  tintMode?: BlankTintMode;
  printZone?: StudioPrintZoneDto;
  geometryCalibration?: BlankGeometryCalibrationDto;
}

export interface PreviewStudioBlankRequest {
  colorHex: string;
  artworkPackageId?: string;
  xOffsetPx?: number;
  yOffsetPx?: number;
  scale?: number;
  printZone?: StudioPrintZoneDto;
  geometryCalibration?: BlankGeometryCalibrationDto;
}

export interface PreviewStudioBlankResponseDto {
  previewBase64: string;
  mimeType: "image/webp" | "image/png";
  widthPx: number;
  heightPx: number;
  resolvedTintMode: BlankTintMode;
  warning?: string | null;
}

export interface BlankReadinessColorInputDto {
  colorHex: string;
  colorName?: string;
  colorSlug?: string;
  fabricType?: string;
  textilePattern?: TextilePattern;
}

export interface BlankFamilyReadinessInputDto {
  blankFamilyKey: string;
  category: BlankCategory;
  views?: string[];
  colors?: BlankReadinessColorInputDto[];
}

export interface BlankFamilyReadinessRequest {
  /**
   * @minItems 1
   * @maxItems 100
   */
  families: [BlankFamilyReadinessInputDto, ...BlankFamilyReadinessInputDto[]];
}

export interface BlankColorwayResolutionDto {
  colorHex: string;
  colorName?: string;
  colorSlug?: string;
  inferredPattern: TextilePattern;
  resolvedTier: BlankTintMode;
  resolvedBaseId?: string | null;
  missingPatternOverride: boolean;
}

export interface BlankFamilyReadinessItemDto {
  blankFamilyKey: string;
  category: BlankCategory;
  status: BlankReadinessStatus;
  calibratedViews: string[];
  calibratedPatterns: TextilePattern[];
  missingPatternColorSlugs: string[];
  colorResolutions: BlankColorwayResolutionDto[];
}

export interface BlankFamilyReadinessResponseDto {
  items: BlankFamilyReadinessItemDto[];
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
  colorName?: string;
  colorSlug?: string;
  textilePattern?: TextilePattern;
  patternSubtype?: PatternSubtype;
  contrastSpec?: ColorwayContrastSpecDto;
}

export interface CreateMockupRenderJobRequest {
  targetType: MockupRenderTargetType;
  targetId: string;
  category: BlankCategory;
  blankFamilyKey?: string | null;
  artworkPackageId: string;
  printProfileId: string;
  placement: PrintPlacement;
  /**
   * @minItems 1
   * @maxItems 36
   */
  colors: [CreateMockupRenderJobColorDto, ...CreateMockupRenderJobColorDto[]];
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
  /**
   * @maxItems 4
   */
  aiHeroColors?: [] | [string] | [string, string] | [string, string, string] | [string, string, string, string];
  printProfile?: PrintProfileDto;
  /**
   * @maxItems 12
   */
  referencePhotoIds?:
    | []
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
    | [string, string, string, string, string, string, string, string, string, string, string, string];
  /**
   * @maxItems 8
   */
  printSpecIds?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string];
  placementNotes?: string | null;
  useGuidedAi?: boolean;
  specProvenance?: PrintSpecProvenance;
  visualCalibration?: PrintZoneVisualCalibrationDto | null;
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

export type CatalogSearchGroupBy = "print_config" | "physical_blank";

export type CatalogPrintTechnique = "dtg" | "embroidery" | "all";

export type CatalogSearchSortBy = "default" | "brand_asc" | "most_colors" | "most_variants";

export interface CatalogPrintConfigOptionDto {
  familyKey: string;
  printCode: string;
  label: string;
  isEmbroidery: boolean;
  familyAttributes: {
    [k: string]: string;
  };
}

export interface CatalogSearchRequest {
  attributeFilters?: {
    [k: string]: string[];
  };
  groupBy?: CatalogSearchGroupBy;
  printTechnique?: CatalogPrintTechnique;
  search?: string;
  sortBy?: CatalogSearchSortBy;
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
  availablePrintConfigs?: CatalogPrintConfigOptionDto[];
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
  productTemplateId?: string | null;
  publishingEligibility?: PublishingEligibility;
  unverifiedPrintSpecWarnings?: string[];
  adminSpecOverride?: AdminSpecOverrideDto | null;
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
  productTemplateId?: string | null;
  publishingEligibility?: PublishingEligibility;
  unverifiedPrintSpecWarnings?: string[];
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
  publishingEligibility?: PublishingEligibility;
  unverifiedPrintSpecWarnings?: string[];
  adminSpecOverride?: AdminSpecOverrideDto | null;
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

export type CilqeProductTemplateStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export type SizeGuideUnit = "cm" | "in";

export type PrintSpecParseConfidence = "HIGH" | "MEDIUM" | "LOW";

export interface TemplateVariantSnapshotDto {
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
}

export interface PrintSpecExtractedAreaDto {
  placement: PrintPlacement;
  label?: string;
  widthInches: number;
  heightInches: number;
  widthCm: number;
  heightCm: number;
  requiredWidthPx: number;
  requiredHeightPx: number;
  minDpi: number;
  confidence: PrintSpecParseConfidence;
}

export interface PrintSpecDocumentDto {
  id: string;
  contentHash: string;
  sourceFilename: string;
  sourceMimeType: string;
  pageCount: number;
  previewStorageKey: string;
  previewUrl: string;
  detectedAreas: PrintSpecExtractedAreaDto[];
  confidence: PrintSpecParseConfidence;
  parserNotes: string[];
  category?: BlankCategory | null;
  manufacturer?: string | null;
  manufacturerSku?: string | null;
  catalogUid?: string | null;
  blankFamilyKey?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ProductTemplateDetailsDto {
  description?: string;
  bulletHighlights?: string[];
  fitSummary?: string;
  careInstructions?: string[];
  tags?: string[];
  skuPrefix?: string;
}

export interface ProductSizeGuideRowDto {
  label: string;
  values: {
    [k: string]: string;
  };
}

export interface ProductSizeGuideDto {
  unit: SizeGuideUnit;
  columns: string[];
  rows: ProductSizeGuideRowDto[];
  diagramDataUrl?: string | null;
  notes?: string | null;
}

export interface ProductTemplatePrintZoneDto {
  placement: PrintPlacement;
  view: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  printSpecId?: string | null;
  printSpecPreviewUrl?: string | null;
  printSpecIds?: string[];
  referencePhotoIds?: string[];
  placementNotes?: string | null;
  studioBlankBaseIds: string[];
  specProvenance?: PrintSpecProvenance;
  riskTier?: PrintSpecRiskTier;
  visualCalibration?: PrintZoneVisualCalibrationDto | null;
  inheritedFromSpecId?: string | null;
  latestSampleVerification?: SampleVerificationRecordDto | null;
}

export interface CilqeProductTemplateDto {
  id: string;
  title: string;
  slug?: string | null;
  status: CilqeProductTemplateStatus;
  wizardStep: number;
  category: BlankCategory;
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
  variants: TemplateVariantSnapshotDto[];
  details: ProductTemplateDetailsDto;
  sizeGuide: ProductSizeGuideDto;
  printZones: ProductTemplatePrintZoneDto[];
  studioBlankBaseIds: string[];
  referencePhotoIds?: string[];
  printSpecIds?: string[];
  publishingEligibility?: PublishingEligibility;
  unverifiedPrintSpecWarnings?: string[];
  adminSpecOverride?: AdminSpecOverrideDto | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProductTemplatesResponseDto {
  items: CilqeProductTemplateDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface CreateProductTemplateRequest {
  title: string;
  slug?: string | null;
  status?: CilqeProductTemplateStatus;
  wizardStep?: number;
  category?: BlankCategory;
  brand?: string | null;
  printPlacementLabel?: string | null;
  fabricSummary?: string | null;
  provider: ProviderId;
  catalogUid: string;
  externalFamilyKey: string;
  familyName: string;
  familyAttributes?: {
    [k: string]: string;
  };
  variantAxes?: string[];
  variants?: TemplateVariantSnapshotDto[];
  details?: ProductTemplateDetailsDto;
  sizeGuide?: ProductSizeGuideDto;
  printZones?: ProductTemplatePrintZoneDto[];
  studioBlankBaseIds?: string[];
  referencePhotoIds?: string[];
  printSpecIds?: string[];
}

export interface UpdateProductTemplateRequest {
  title?: string;
  slug?: string | null;
  status?: CilqeProductTemplateStatus;
  wizardStep?: number;
  category?: BlankCategory;
  familyName?: string;
  brand?: string | null;
  printPlacementLabel?: string | null;
  fabricSummary?: string | null;
  familyAttributes?: {
    [k: string]: string;
  };
  variantAxes?: string[];
  variants?: TemplateVariantSnapshotDto[];
  details?: ProductTemplateDetailsDto;
  sizeGuide?: ProductSizeGuideDto;
  printZones?: ProductTemplatePrintZoneDto[];
  studioBlankBaseIds?: string[];
  referencePhotoIds?: string[];
  printSpecIds?: string[];
}

export interface CreateOfferFromTemplateRequest {
  title?: string;
  country: string;
  currency: string;
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
}

export interface AddTemplateToBundleRequest {
  bundleId?: string;
  newBundleTitle?: string;
  label?: string;
  quantity?: number;
  country: string;
  currency: string;
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
}

export interface ProductReferencePhotoDto {
  id: string;
  blankFamilyKey: string;
  category: BlankCategory;
  view: string;
  label: string;
  notes?: string | null;
  colorSlug?: string | null;
  textilePattern?: TextilePattern | null;
  patternSubtype?: PatternSubtype | null;
  photoRole?: ReferencePhotoRole;
  contentHash: string;
  storageKey: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  widthPx: number;
  heightPx: number;
  imageUrl: string;
  createdBy: string;
  createdAt: string;
}

export interface GenerateGuidedMockupPreviewRequest {
  category: BlankCategory;
  view: string;
  placement: PrintPlacement;
  artworkPackageId: string;
  /**
   * @minItems 1
   * @maxItems 8
   */
  referencePhotoIds:
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string];
  /**
   * @maxItems 6
   */
  printSpecIds?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string];
  widthInches?: number;
  heightInches?: number;
  placementNotes?: string | null;
  colorHex?: string;
  colorName?: string;
  colorSlug?: string;
  textilePattern?: TextilePattern;
  patternSubtype?: PatternSubtype;
  contrastSpec?: ColorwayContrastSpecDto;
  outputQuality?: GuidedOutputQuality;
  scenePreset?: MockupScenePreset | null;
  customPrompt?: string;
  specProvenance?: PrintSpecProvenance;
  visualCalibration?: PrintZoneVisualCalibrationDto | null;
}

export interface GenerateGuidedMockupPreviewResponseDto {
  previewBase64: string;
  mimeType: "image/webp" | "image/png";
  widthPx: number;
  heightPx: number;
  view: string;
  placement: PrintPlacement;
  referencePhotoCount: number;
  printGuideCount: number;
  engine: "GEMINI_MULTIMODAL" | "GEMINI_MOCK";
  notes?: string | null;
  usedSyntheticGuide?: boolean;
}

export interface SynthesizePatternedBlankRequest {
  blankFamilyKey: string;
  category: BlankCategory;
  view: string;
  baseReferencePhotoId: string;
  swatchReferencePhotoId?: string | null;
  colorSlug: string;
  colorName: string;
  colorHex?: string;
  textilePattern: TextilePattern;
  patternSubtype?: PatternSubtype;
  contrastSpec?: ColorwayContrastSpecDto;
  outputQuality?: GuidedOutputQuality;
  customPrompt?: string;
  specProvenance?: PrintSpecProvenance;
  visualCalibration?: PrintZoneVisualCalibrationDto | null;
}

export interface SynthesizePatternedBlankResponseDto {
  photo: ProductReferencePhotoDto;
  engine: "GEMINI_MULTIMODAL" | "GEMINI_MOCK";
  replayed: boolean;
}

export interface SupplierPrintZoneDto {
  placement: PrintPlacement;
  view: string;
  label: string;
  sourceCodes: string[];
  includedInSelectedFamily: boolean;
  widthInches?: number;
  heightInches?: number;
  minDpi?: number;
}

export interface CatalogFamilyPrintZonesRequest {
  familyKey: string;
  familyAttributes?: {
    [k: string]: string;
  };
  sampleProductUid?: string;
}

export interface CatalogFamilyPrintZonesResponseDto {
  provider: ProviderId;
  catalogUid: string;
  familyKey: string;
  zones: SupplierPrintZoneDto[];
}

export interface ResolveSupplierProductRequest {
  productUid: string;
  catalogUid?: string;
}

export type PrintSpecRiskTier = "TIER_1_PLATEN" | "TIER_2_GEOMETRY" | "TIER_3_STRUCTURAL";

export type PrintSpecProvenance =
  | "SUPPLIER_GUIDE"
  | "SAMPLE_VERIFIED"
  | "MANUFACTURER_SKU_INHERITED"
  | "DYNAMIC_DIMENSIONS"
  | "VISUAL_CALIBRATED"
  | "MANUAL_ESTIMATE"
  | "CATEGORY_FALLBACK";

export type PrintAnchorMode = "TOP_CENTER" | "CENTER" | "BOTTOM_CENTER" | "FULL_WRAP";

export type PrintExclusionZoneKind = "COLLAR" | "POCKET" | "SEAM" | "HANDLE" | "CAMERA_CUTOUT" | "RIM" | "CUSTOM";

export interface NormalizedPrintRegionDto {
  xNorm: number;
  yNorm: number;
  widthNorm: number;
  heightNorm: number;
  rotationDeg?: number;
  anchorMode: PrintAnchorMode;
}

export interface PrintExclusionZoneDto {
  kind: PrintExclusionZoneKind;
  label?: string | null;
  xNorm: number;
  yNorm: number;
  widthNorm: number;
  heightNorm: number;
}

export interface PrintZoneVisualCalibrationDto {
  referencePhotoId: string;
  region: NormalizedPrintRegionDto;
  /**
   * @maxItems 8
   */
  exclusionZones?:
    | []
    | [PrintExclusionZoneDto]
    | [PrintExclusionZoneDto, PrintExclusionZoneDto]
    | [PrintExclusionZoneDto, PrintExclusionZoneDto, PrintExclusionZoneDto]
    | [PrintExclusionZoneDto, PrintExclusionZoneDto, PrintExclusionZoneDto, PrintExclusionZoneDto]
    | [
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto
      ]
    | [
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto
      ]
    | [
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto
      ]
    | [
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto,
        PrintExclusionZoneDto
      ];
  updatedAt: string;
}

export interface ResolveSupplierProductResponseDto {
  matchedProductUid: string;
  catalogUid: string;
  fallbackSingleVariant: boolean;
  family: CatalogFamilyVariantsResponseDto;
}

export type PrintSpecMatchConfidence = "EXACT_MANUFACTURER_SKU" | "SAME_FAMILY" | "EQUIVALENT_CATEGORY_DIMENSIONS";

export type PublishingEligibility = "LIVE_READY" | "SAMPLE_ONLY" | "BLOCKED";

export interface PrintSpecSuggestionDto {
  spec: PrintSpecDocumentDto;
  matchConfidence: PrintSpecMatchConfidence;
  matchReason: string;
}

export interface PrintSpecSuggestionsResponseDto {
  items: PrintSpecSuggestionDto[];
}

export interface GenerateCalibrationGridRequest {
  widthInches: number;
  heightInches: number;
  minDpi?: number;
  bleedMarginPx?: number;
  safeMarginPx?: number;
  requireAlpha?: boolean;
  label?: string | null;
}

export interface CalibrationGridResponseDto {
  contentHash: string;
  storageKey: string;
  imageUrl: string;
  widthPx: number;
  heightPx: number;
  dpi: number;
  requireAlpha: boolean;
}

export interface SampleVerificationRecordDto {
  id: string;
  productTemplateId: string;
  placement: PrintPlacement;
  sampleOrderRef?: string | null;
  measuredWidthInches: number;
  measuredHeightInches: number;
  topOffsetInches?: number | null;
  horizontalDriftMm?: number | null;
  bleedObservedMm?: number | null;
  samplePhotoReferenceId?: string | null;
  notes?: string | null;
  verifiedBy: string;
  verifiedAt: string;
}

export interface VerifyPrintZoneSampleRequest {
  sampleOrderRef?: string | null;
  measuredWidthInches: number;
  measuredHeightInches: number;
  topOffsetInches?: number | null;
  horizontalDriftMm?: number | null;
  bleedObservedMm?: number | null;
  samplePhotoReferenceId?: string | null;
  notes?: string | null;
}

export interface VerifyPrintZoneSampleResponseDto {
  template: CilqeProductTemplateDto;
  verification: SampleVerificationRecordDto;
}

export interface SampleVerificationsListResponseDto {
  items: SampleVerificationRecordDto[];
}

export interface AdminSpecOverrideDto {
  reason: string;
  approvedBy: string;
  approvedAt: string;
  riskTier: "TIER_2_GEOMETRY";
}

export interface AdminSpecOverrideRequest {
  reason: string;
}

export type ReviewStatus = "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

export type ReviewDecisionType = "APPROVE" | "REJECT" | "REQUEST_CHANGES";

export type ReviewDecisionSource = "DASHBOARD" | "SLACK";

export type RejectionReasonCode =
  | "LOW_DPI_OR_BLURRY"
  | "MISALIGNED_PRINT_ZONE"
  | "COLOR_OR_MOCKUP_DEFECT"
  | "UNSAFE_MARGIN"
  | "COPY_OR_BRAND_VOICE"
  | "MISSING_SIZE_GUIDE"
  | "IP_OR_TRADEMARK_RISK"
  | "PRINT_SPEC_UNVERIFIED"
  | "OTHER";

export type PublishTargetStatus = "DRAFT" | "ACTIVE";

export type PublishJobStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";

export interface StorefrontListingCopyDto {
  seoTitle: string;
  metaDescription: string;
  handle: string;
  descriptionHtml: string;
  bulletHighlights: string[];
  fitSummary?: string | null;
  careInstructions: string[];
  tags: string[];
  collections: string[];
  productType?: string | null;
  vendor?: string | null;
  sizeGuide?: ProductSizeGuideDto | null;
}

export interface ProductDraftDto {
  id: string;
  offerId: string;
  productTemplateId?: string | null;
  version: number;
  contentHash: string;
  reviewId: string;
  reviewStatus: ReviewStatus;
  title: string;
  listingCopy: StorefrontListingCopyDto;
  country: string;
  currency: string;
  familyName?: string | null;
  brand?: string | null;
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
  pricing: OfferPricingConfigDto;
  marginSummary: MarginSummaryDto;
  creativeBinding: OfferCreativeBindingDto;
  publishingEligibility: PublishingEligibility;
  unverifiedPrintSpecWarnings: string[];
  skuPrefix: string;
  seoWarnings: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductDraftRequest {
  offerId: string;
  productTemplateId?: string | null;
  title: string;
  listingCopy: StorefrontListingCopyDto;
  country: string;
  currency: string;
  familyName?: string | null;
  brand?: string | null;
  /**
   * @minItems 1
   */
  variants: [OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]];
  pricing: OfferPricingConfigDto;
  marginSummary: MarginSummaryDto;
  creativeBinding: OfferCreativeBindingDto;
  publishingEligibility: PublishingEligibility;
  unverifiedPrintSpecWarnings?: string[];
  skuPrefix: string;
}

export interface UpdateProductDraftRequest {
  title?: string;
  listingCopy?: StorefrontListingCopyDto;
  skuPrefix?: string;
}

export interface PaginatedProductDraftsResponseDto {
  items: ProductDraftDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface ReviewItemDto {
  reviewId: string;
  draftId: string;
  offerId: string;
  title: string;
  currentVersion: number;
  currentContentHash: string;
  status: ReviewStatus;
  triagePriority: number;
  publishingEligibility: PublishingEligibility;
  minMarginBps: number;
  submittedBy: string;
  submittedAt: string;
  updatedAt: string;
}

export interface ReviewDecisionDto {
  id: string;
  reviewId: string;
  version: number;
  contentHash: string;
  decision: ReviewDecisionType;
  source: ReviewDecisionSource;
  reasonCodes: RejectionReasonCode[];
  notes?: string | null;
  reviewerId: string;
  reviewerRoles: string[];
  dwellMs?: number | null;
  decidedAt: string;
}

export interface ReviewDetailDto {
  review: ReviewItemDto;
  draft: ProductDraftDto;
  decisions: ReviewDecisionDto[];
}

export interface SubmitReviewDecisionRequest {
  expectedVersion: number;
  expectedContentHash: string;
  decision: ReviewDecisionType;
  reasonCodes?: RejectionReasonCode[];
  notes?: string | null;
  dwellMs?: number | null;
}

export interface EditAndApproveReviewRequest {
  expectedVersion: number;
  expectedContentHash: string;
  title?: string;
  listingCopy: StorefrontListingCopyDto;
  skuPrefix?: string;
  notes?: string | null;
  dwellMs?: number | null;
}

export interface ReviewMetricsSummaryDto {
  totalDecisions: number;
  approvedCount: number;
  rejectedCount: number;
  changesRequestedCount: number;
  approvalRate: number;
  medianDwellMs: number | null;
  rubberStampAlert: boolean;
  sampleSize: number;
}

export interface PaginatedReviewsResponseDto {
  items: ReviewItemDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface PublishToShopifyRequest {
  draft: ProductDraftDto;
  approvedDecision: ReviewDecisionDto;
  targetStatus?: PublishTargetStatus;
  mockupDataUrls?: {
    [k: string]: string;
  };
}

export interface PublishJobDto {
  jobId: string;
  workflowId: string;
  provider: "shopify";
  idempotencyKey: string;
  offerId: string;
  productDraftId: string;
  reviewId: string;
  reviewVersion: number;
  contentHash: string;
  targetStatus: PublishTargetStatus;
  providerMode: ProviderMode;
  dryRun: boolean;
  status: PublishJobStatus;
  receiptId?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  requestedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishReceiptDto {
  id: string;
  jobId: string;
  provider: "shopify";
  providerMode: ProviderMode;
  dryRun: boolean;
  shopifyStoreDomain: string;
  shopifyProductId: string;
  shopifyAdminUrl: string;
  handle: string;
  status: PublishTargetStatus;
  targetStatus: PublishTargetStatus;
  offerId: string;
  productDraftId: string;
  reviewId: string;
  reviewVersion: number;
  contentHash: string;
  idempotencyKey: string;
  uploadedMediaCount: number;
  variantCount: number;
  publishedBy: string;
  publishedAt: string;
}

export interface PaginatedPublishReceiptsResponseDto {
  items: PublishReceiptDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface ShopifyVariantBindingDto {
  id: string;
  shopifyStoreDomain: string;
  shopifyProductId: string;
  shopifyVariantId: string;
  sku: string;
  offerId: string;
  productDraftId: string;
  externalProductUid: string;
  placementsJson: string;
  artworkContentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopifyVariantBindingsResponseDto {
  items: ShopifyVariantBindingDto[];
}
