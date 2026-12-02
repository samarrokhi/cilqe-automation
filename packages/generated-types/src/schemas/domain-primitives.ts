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

export type RawProductFamilyStatus = "IMPORTED" | "SHORTLISTED" | "ARCHIVED";

export type RawProductVariantStatus = "ACTIVE" | "DEACTIVATED" | "DEPRECATED" | "DISCONTINUED";

export type RawProductRunMode = "catalog_filter" | "product_uids" | "enrich_prices";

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
  productStatus: RawProductVariantStatus;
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

export interface PaginatedRawProductFamiliesResponseDto {
  items: RawProductFamilyDto[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface RawProductDimensionDto {
  key: string;
  value: string;
  measureUnit: string;
}

export interface RawProductFamilyBasePriceSummaryDto {
  country: string;
  currency: string;
  minUnitCostCents: number;
  maxUnitCostCents: number;
  pricedVariantCount: number;
  totalVariantCount: number;
}

export interface RawProductVariantDto {
  id: string;
  externalProductUid: string;
  status: RawProductVariantStatus;
  title: string;
  options: {
    [k: string]: string;
  };
  colorHex: string | null;
  weightGrams: number | null;
  dimensions: RawProductDimensionDto[];
  isPrintable: boolean | null;
  isStockable: boolean | null;
  supportedCountries: string[];
  notSupportedCountries: string[];
  isSelectedForOffers: boolean;
  prices: MarketPriceDto[];
}

export interface RawProductFamilyDto {
  id: string;
  provider: ProviderId;
  externalFamilyKey: string;
  catalogUid: string;
  name: string;
  category: BlankCategory;
  status: RawProductFamilyStatus;
  version: number;
  contentHash: string;
  familyAttributes: {
    [k: string]: string;
  };
  variantAxes: string[];
  basePriceSummaries: RawProductFamilyBasePriceSummaryDto[];
  /**
   * @minItems 1
   */
  variants: [RawProductVariantDto, ...RawProductVariantDto[]];
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngestRawProductsRequest {
  mode: "catalog_filter" | "product_uids";
  catalogUid?: string;
  attributeFilters?: {
    [k: string]: string[];
  };
  limit?: number;
  offset?: number;
  /**
   * @minItems 1
   * @maxItems 100
   */
  productUids?: [string, ...string[]];
  country?: string;
  currency?: string;
  fetchBasePrice?: boolean;
}

export interface RawProductVariantSelectionPatch {
  externalProductUid: string;
  isSelectedForOffers: boolean;
}

export interface UpdateRawProductFamilyRequest {
  name?: string;
  category?: BlankCategory;
  status?: RawProductFamilyStatus;
  variantSelections?: RawProductVariantSelectionPatch[];
}

export interface EnrichFamilyPricesRequest {
  country: string;
  currency: string;
  /**
   * @minItems 1
   * @maxItems 100
   */
  variantProductUids?: [string, ...string[]];
}

export interface RawProductIngestionItemResultDto {
  externalFamilyKey: string;
  familyTitle: string | null;
  outcome: IngestionItemOutcome;
  familyId: string | null;
  version: number | null;
  variantCount: number;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface RawProductIngestionRunDto {
  runId: string;
  workflowId: string;
  provider: ProviderId;
  mode: RawProductRunMode;
  idempotencyKey: string;
  requestedBy: string;
  country: string;
  currency: string;
  status: IngestionRunStatus;
  items: RawProductIngestionItemResultDto[];
  createdAt: string;
  updatedAt: string;
}
