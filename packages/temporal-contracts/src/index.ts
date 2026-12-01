export const TASK_QUEUES = {
  CATALOG_READINESS: 'cilqe-catalog-readiness',
  PRODUCT_CREATION: 'cilqe-product-creation',
  CAMPAIGN_LAUNCH: 'cilqe-campaign-launch',
} as const;

export const SIGNALS = {
  APPROVE_TEMPLATE: 'approveTemplate',
} as const;

export const QUERIES = {
  GET_READINESS_STATUS: 'getReadinessStatus',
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
