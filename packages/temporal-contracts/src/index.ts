export const TASK_QUEUES = {
  CATALOG_READINESS: 'cilqe-catalog-readiness',
  TEMPLATE_INGESTION: 'cilqe-template-ingestion',
  CATALOG_ACTIVITIES: 'cilqe-catalog-activities',
  PRODUCT_CREATION: 'cilqe-product-creation',
  CAMPAIGN_LAUNCH: 'cilqe-campaign-launch',
} as const;

export const SIGNALS = {
  APPROVE_TEMPLATE: 'approveTemplate',
} as const;

export const QUERIES = {
  GET_READINESS_STATUS: 'getReadinessStatus',
  GET_INGESTION_STATUS: 'getIngestionStatus',
} as const;

export interface CatalogReadinessWorkflowInput {
  readonly templateId: string;
  readonly gelatoProductUid: string;
  readonly requestedBy: string;
}

export interface ApproveTemplateSignalPayload {
  readonly reviewerId: string;
  readonly approved: boolean;
  readonly notes?: string;
}

export type ReadinessStage =
  | 'VALIDATING_PRINT_SPECS'
  | 'AWAITING_HITL_APPROVAL'
  | 'APPROVED'
  | 'REJECTED';

export interface CatalogReadinessStatus {
  readonly templateId: string;
  readonly stage: ReadinessStage;
  readonly reviewerId?: string;
  readonly notes?: string;
}

export interface CatalogActivities {
  verifyTemplatePrintSpecs(input: {
    templateId: string;
    gelatoProductUid: string;
  }): Promise<{ ready: boolean; reason?: string }>;
  notifyHitlReviewRequested(input: {
    templateId: string;
    requestedBy: string;
  }): Promise<void>;
}

export interface NormalizedProviderPrintArea {
  readonly placeholderName: string;
  readonly name: string;
  readonly widthInches: number;
  readonly heightInches: number;
  readonly minDpi: number;
  readonly xOffsetPx: number;
  readonly yOffsetPx: number;
  readonly bleedMarginPx: number;
  readonly safeMarginPx: number;
}

export interface NormalizedProviderVariant {
  readonly externalVariantId: string;
  readonly externalProductUid: string;
  readonly title: string;
  readonly options: Record<string, string>;
  readonly printAreas: readonly NormalizedProviderPrintArea[];
}

export interface NormalizedProviderTemplate {
  readonly provider: 'gelato';
  readonly externalTemplateId: string;
  readonly name: string;
  readonly inferredCategory:
    | 'mug'
    | 't-shirt'
    | 'hoodie'
    | 'poster'
    | 'tote'
    | 'phone-case'
    | 'pillow'
    | 'uncategorized';
  readonly previewUrl: string | null;
  readonly variants: readonly NormalizedProviderVariant[];
}

export interface NormalizedMarketPrice {
  readonly externalProductUid: string;
  readonly country: string;
  readonly currency: string;
  readonly unitCostCents: number;
}

export interface NormalizedPreviewAsset {
  readonly sourceUrl: string;
  readonly storageKey: string;
  readonly contentHash: string;
  readonly mimeType: string;
}

export interface TemplateIngestionWorkflowInput {
  readonly runId: string;
  readonly provider: 'gelato';
  readonly templateIds: readonly string[];
  readonly country: string;
  readonly currency: string;
  readonly overwritePlacementOverrides: boolean;
  readonly requestedBy: string;
}

export interface TemplateSyncChildWorkflowInput {
  readonly runId: string;
  readonly provider: 'gelato';
  readonly template: NormalizedProviderTemplate;
  readonly pricesByProductUid: Record<string, NormalizedMarketPrice>;
  readonly overwritePlacementOverrides: boolean;
  readonly requestedBy: string;
}

export interface TemplateSyncChildWorkflowResult {
  readonly externalTemplateId: string;
  readonly outcome: 'CREATED' | 'UPDATED' | 'UNCHANGED' | 'FAILED';
  readonly templateId?: string;
  readonly version?: number;
  readonly errorCode?: string;
  readonly errorMessage?: string;
}

export interface TemplateIngestionItemStatus {
  readonly externalTemplateId: string;
  readonly outcome: 'CREATED' | 'UPDATED' | 'UNCHANGED' | 'FAILED';
  readonly templateId?: string | null;
  readonly version?: number | null;
  readonly errorCode?: string | null;
  readonly errorMessage?: string | null;
}

export interface TemplateIngestionStatus {
  readonly runId: string;
  readonly provider: 'gelato';
  readonly status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED';
  readonly items: readonly TemplateIngestionItemStatus[];
}

export interface CatalogTemplateIngestionActivities {
  fetchAndNormalizeProviderTemplate(input: {
    provider: 'gelato';
    externalTemplateId: string;
  }): Promise<NormalizedProviderTemplate>;

  fetchProductUnitPrices(input: {
    provider: 'gelato';
    externalProductUids: readonly string[];
    country: string;
    currency: string;
  }): Promise<Record<string, NormalizedMarketPrice>>;

  mirrorPreviewAsset(input: {
    provider: 'gelato';
    externalTemplateId: string;
    sourceUrl: string | null;
  }): Promise<NormalizedPreviewAsset | null>;

  upsertIngestedBlankTemplate(input: {
    runId: string;
    template: NormalizedProviderTemplate;
    pricesByProductUid: Record<string, NormalizedMarketPrice>;
    previewAsset: NormalizedPreviewAsset | null;
    overwritePlacementOverrides: boolean;
    requestedBy: string;
  }): Promise<TemplateSyncChildWorkflowResult>;

  recordIngestionRunState(input: {
    runId: string;
    status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED';
    items: readonly TemplateIngestionItemStatus[];
  }): Promise<void>;
}
