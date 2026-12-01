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
