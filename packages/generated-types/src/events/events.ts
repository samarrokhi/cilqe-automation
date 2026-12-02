/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export interface BlankTemplateCreated {
  eventId: string;
  occurredAt: string;
  templateId: string;
  gelatoProductUid: string;
  category: string;
}

export interface BlankTemplateIngested {
  eventId: string;
  occurredAt: string;
  templateId: string;
  provider: string;
  externalTemplateId: string;
  version: number;
  variantCount: number;
  isNew: boolean;
  idempotencyKey: string;
}

export interface BlankTemplateRevisionRecorded {
  eventId: string;
  occurredAt: string;
  templateId: string;
  provider: string;
  version: number;
  changeSource: "INGESTION" | "OPERATOR_EDIT" | "STATUS_CHANGE";
  breakingPrintChange: boolean;
  demotedToNeedsReview: boolean;
  contentHash: string;
  idempotencyKey: string;
}

export interface TemplateIngestionCompleted {
  eventId: string;
  occurredAt: string;
  runId: string;
  provider: string;
  status: "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  failedCount: number;
  idempotencyKey: string;
}

export interface RawProductFamilyIngested {
  eventId: string;
  occurredAt: string;
  familyId: string;
  provider: string;
  externalFamilyKey: string;
  catalogUid: string;
  version: number;
  variantCount: number;
  isNew: boolean;
  idempotencyKey: string;
}

export interface RawProductPricesEnriched {
  eventId: string;
  occurredAt: string;
  familyId: string;
  provider: string;
  country: string;
  currency: string;
  pricedVariantCount: number;
  version: number;
  idempotencyKey: string;
}

export interface ProductDraftStaged {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  draftId: string;
  contentHash: string;
}

export interface ReviewDecisionRecorded {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES";
  reviewerId: string;
  notes?: string;
}

export interface OperatorUserCreated {
  eventId: string;
  occurredAt: string;
  userId: string;
  email: string;
  roles: ("admin" | "operator" | "viewer")[];
  actorId: string;
}

export interface OperatorRoleUpdated {
  eventId: string;
  occurredAt: string;
  userId: string;
  roles: ("admin" | "operator" | "viewer")[];
  isActive: boolean;
  actorId: string;
}

export interface OperatorSessionRevoked {
  eventId: string;
  occurredAt: string;
  userId: string;
  revokedCount: number;
  reason: string;
  actorId: string;
}
