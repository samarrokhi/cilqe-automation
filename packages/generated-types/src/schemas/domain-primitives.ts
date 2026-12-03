/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export type ProviderMode = "mock" | "sandbox" | "live";

export type ProviderId = "gelato";

export type BlankCategory =
  "mug" | "t-shirt" | "hoodie" | "poster" | "tote" | "phone-case" | "pillow" | "uncategorized";

export type BlankTemplateStatus = "DRAFT" | "ACTIVE" | "NEEDS_REVIEW" | "ARCHIVED";

export type TemplateVariantStatus = "ACTIVE" | "DISCONTINUED";

export type IngestionRunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";

export type IngestionItemOutcome = "CREATED" | "UPDATED" | "UNCHANGED" | "FAILED";

export type RevisionChangeSource = "INGESTION" | "OPERATOR_EDIT" | "STATUS_CHANGE";

export type ReviewDecision = "APPROVE" | "REJECT" | "REQUEST_CHANGES";

export interface PrintArea {
  placeholderName: string;
  name: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  xOffsetPx: number;
  yOffsetPx: number;
  bleedMarginPx: number;
  safeMarginPx: number;
}

export interface MarketPriceDto {
  country: string;
  currency: string;
  unitCostCents: number;
}

export interface PreviewAssetDto {
  sourceUrl: string;
  storageKey: string;
  contentHash: string;
  mimeType: string;
}

export interface TemplateVariantDto {
  id: string;
  externalVariantId: string;
  externalProductUid: string;
  status: TemplateVariantStatus;
  title: string;
  options: {
    [k: string]: string;
  };
  /**
   * @minItems 1
   */
  prices: [MarketPriceDto, ...MarketPriceDto[]];
  /**
   * @minItems 1
   */
  printAreas: [PrintArea, ...PrintArea[]];
}

export interface BlankTemplateDto {
  id: string;
  provider: ProviderId;
  externalTemplateId: string;
  version: number;
  contentHash: string;
  name: string;
  category: BlankCategory;
  status: BlankTemplateStatus;
  previewAsset: PreviewAssetDto | null;
  /**
   * @minItems 1
   */
  variants: [TemplateVariantDto, ...TemplateVariantDto[]];
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateDiffSummaryDto {
  priceChanges: {
    externalVariantId: string;
    country: string;
    currency: string;
    previousUnitCostCents: number | null;
    nextUnitCostCents: number;
  }[];
  variantsAdded: string[];
  variantsRemoved: string[];
  printAreaChanges: {
    externalVariantId: string;
    placeholderName: string;
    reason: string;
    breaking: boolean;
  }[];
  placementOverrideChanges: {
    externalVariantId: string;
    placeholderName: string;
  }[];
  statusChange: {
    from: BlankTemplateStatus;
    to: BlankTemplateStatus;
  } | null;
}

export interface BlankTemplateRevisionDto {
  id: string;
  templateId: string;
  version: number;
  changeSource: RevisionChangeSource;
  actorId: string | null;
  runId: string | null;
  contentHash: string;
  breakingPrintChange: boolean;
  diffSummary: TemplateDiffSummaryDto;
  snapshot: BlankTemplateDto;
  createdAt: string;
}

export interface IngestTemplatesRequest {
  /**
   * @minItems 1
   * @maxItems 50
   */
  templateIds: [string, ...string[]];
  country?: string;
  currency?: string;
  overwritePlacementOverrides?: boolean;
}

export interface PlacementOverridePatch {
  externalVariantId: string;
  placeholderName: string;
  xOffsetPx?: number;
  yOffsetPx?: number;
  bleedMarginPx?: number;
  safeMarginPx?: number;
}

export interface UpdateBlankTemplateRequest {
  name?: string;
  category?: BlankCategory;
  status?: BlankTemplateStatus;
  placementOverrides?: PlacementOverridePatch[];
}

export interface IngestionItemResultDto {
  externalTemplateId: string;
  outcome: IngestionItemOutcome;
  templateId?: string | null;
  version?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}

export interface IngestionRunDto {
  runId: string;
  workflowId: string;
  provider: ProviderId;
  idempotencyKey: string;
  requestedBy: string;
  country: string;
  currency: string;
  status: IngestionRunStatus;
  items: IngestionItemResultDto[];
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

export interface ProductOfferDto {
  id: string;
  title: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface ProductBundleDto {
  id: string;
  title: string;
  country: string;
  currency: string;
  items: ProductBundleItemDto[];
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
